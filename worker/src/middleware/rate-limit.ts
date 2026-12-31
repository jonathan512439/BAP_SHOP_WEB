import type { MiddlewareHandler } from 'hono'
import type { HonoEnv } from '../types/env'
import { logWarn } from '../lib/logger'
import { getClientIp } from '../lib/request-ip'

type RateLimitMode = 'errors-only' | 'all'
type RateLimitIdentity = 'ip' | 'admin-or-ip'

type RateLimitConfig = {
  keyPrefix: string
  maxAttempts: number
  windowSec: number
  mode?: RateLimitMode
  identity?: RateLimitIdentity
}

const DEFAULT_WINDOW_SEC = 15 * 60
const DEFAULT_MAX_ATTEMPTS = 5

export const RATE_LIMITS = {
  login: {
    keyPrefix: 'rl:login',
    maxAttempts: 5,
    windowSec: 15 * 60,
    mode: 'errors-only',
    identity: 'ip',
  },
  authSession: {
    keyPrefix: 'rl:auth-session',
    maxAttempts: 240,
    windowSec: 60,
    mode: 'all',
    identity: 'admin-or-ip',
  },
  publicOrders: {
    keyPrefix: 'rl:orders',
    maxAttempts: 10,
    windowSec: 60 * 60,
    mode: 'all',
    identity: 'ip',
  },
  passwordChange: {
    keyPrefix: 'rl:password-change',
    maxAttempts: 5,
    windowSec: 15 * 60,
    mode: 'errors-only',
    identity: 'admin-or-ip',
  },
  adminMutation: {
    keyPrefix: 'rl:admin-mutation',
    maxAttempts: 120,
    windowSec: 15 * 60,
    mode: 'all',
    identity: 'admin-or-ip',
  },
  imageUpload: {
    keyPrefix: 'rl:img-upload',
    maxAttempts: 30,
    windowSec: 5 * 60,
    mode: 'all',
    identity: 'admin-or-ip',
  },
  brandingUpload: {
    keyPrefix: 'rl:branding-upload',
    maxAttempts: 15,
    windowSec: 5 * 60,
    mode: 'all',
    identity: 'admin-or-ip',
  },
  health: {
    keyPrefix: 'rl:health',
    maxAttempts: 240,
    windowSec: 60,
    mode: 'all',
    identity: 'ip',
  },
} satisfies Record<string, RateLimitConfig>

function getRateLimitIdentity(c: Parameters<MiddlewareHandler<HonoEnv>>[0], identity: RateLimitIdentity) {
  if (identity === 'admin-or-ip') {
    const adminId = c.get('adminId')
    if (adminId) return `admin:${adminId}`
  }

  return `ip:${getClientIp(c) ?? 'unknown'}`
}

/**
 * Rate limiting con el binding nativo de Workers. A diferencia de KV, el conteo es
 * atomico dentro de cada ubicacion de Cloudflare, asi que rafagas concurrentes
 * no pueden saltarse el limite. Si el binding no existe (tests/local), no bloquea.
 */
export const edgeRateLimitMiddleware = (
  binding: 'LOGIN_RATE_LIMITER' | 'ORDERS_RATE_LIMITER'
): MiddlewareHandler<HonoEnv> => {
  return async (c, next) => {
    const limiter = c.env[binding]
    if (limiter) {
      try {
        const { success } = await limiter.limit({ key: `${binding}:${getClientIp(c) ?? 'unknown'}` })
        if (!success) {
          logWarn('edge_rate_limit_blocked', { requestId: c.get('requestId'), binding })
          return c.json(
            { success: false, error: 'Demasiados intentos. Espera un minuto antes de volver a intentar.' },
            429,
            { 'Retry-After': '60' }
          )
        }
      } catch (error) {
        logWarn('edge_rate_limit_failed', {
          requestId: c.get('requestId'),
          binding,
          error: error instanceof Error ? error.message : 'unknown',
        })
      }
    }

    await next()
  }
}

function shouldCountResponse(status: number, mode: RateLimitMode) {
  if (mode === 'all') return true
  return status === 401 || status === 403 || status === 422
}

// KV no acepta expiraciones a menos de 60 segundos en el futuro.
const KV_MIN_EXPIRATION_SEC = 60

type RateLimitWindow = {
  count: number
  /** Fin de la ventana, en segundos epoch. */
  resetAt: number
}

/**
 * Lee el contador guardado. Devuelve null si no hay ventana vigente: clave ausente,
 * ventana ya vencida o formato antiguo (un entero sin fecha de fin), que se descarta
 * para no arrastrar conteos de una ventana que nunca se cerraba.
 */
function parseWindow(raw: string | null, nowSec: number): RateLimitWindow | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<RateLimitWindow> | null
    if (
      parsed &&
      typeof parsed.count === 'number' &&
      typeof parsed.resetAt === 'number' &&
      parsed.resetAt > nowSec
    ) {
      return { count: parsed.count, resetAt: parsed.resetAt }
    }
  } catch {
    // Valor corrupto: se empieza una ventana nueva.
  }
  return null
}

function formatWait(seconds: number) {
  if (seconds < 60) return `${seconds} segundos`
  const minutes = Math.ceil(seconds / 60)
  return minutes === 1 ? '1 minuto' : `${minutes} minutos`
}

/**
 * Rate limiting con Cloudflare KV, en ventana fija: la ventana empieza con la primera
 * peticion contada y termina windowSec despues, sin importar cuantas peticiones haya.
 * (Antes cada peticion renovaba el TTL, asi que el contador no se reiniciaba mientras
 * hubiera actividad y bloqueaba a un admin que trabajaba de forma continua.)
 * KV es eventualmente consistente entre regiones: esto reduce abuso en la app,
 * pero no reemplaza las reglas WAF de Cloudflare.
 */
export const rateLimitMiddleware = (
  keyOrConfig: string | RateLimitConfig,
  maxAttempts = DEFAULT_MAX_ATTEMPTS,
  windowSec = DEFAULT_WINDOW_SEC
): MiddlewareHandler<HonoEnv> => {
  return async (c, next) => {
    const config: RateLimitConfig =
      typeof keyOrConfig === 'string'
        ? {
            keyPrefix: keyOrConfig,
            maxAttempts,
            windowSec,
            mode: 'errors-only',
            identity: 'ip',
          }
        : keyOrConfig

    const mode = config.mode ?? 'errors-only'
    const identity = config.identity ?? 'ip'
    const kvKey = `${config.keyPrefix}:${getRateLimitIdentity(c, identity)}`

    let raw: string | null = null
    try {
      raw = await c.env.KV.get(kvKey)
    } catch (error) {
      logWarn('rate_limit_kv_read_failed', {
        requestId: c.get('requestId'),
        keyPrefix: config.keyPrefix,
        error: error instanceof Error ? error.message : 'unknown',
      })
      await next()
      return
    }

    const nowSec = Math.floor(Date.now() / 1000)
    const current = parseWindow(raw, nowSec)
    const attempts = current?.count ?? 0

    if (current && attempts >= config.maxAttempts) {
      const retryAfter = Math.max(1, current.resetAt - nowSec)
      logWarn('rate_limit_blocked', {
        requestId: c.get('requestId'),
        keyPrefix: config.keyPrefix,
        attempts,
        retryAfter,
      })
      return c.json(
        {
          success: false,
          error: `Demasiados intentos. Espera ${formatWait(retryAfter)} antes de volver a intentar.`,
        },
        429,
        {
          'Retry-After': String(retryAfter),
          'X-RateLimit-Limit': String(config.maxAttempts),
          'X-RateLimit-Remaining': '0',
        }
      )
    }

    await next()

    const status = c.res.status

    if (shouldCountResponse(status, mode)) {
      const nextAttempts = attempts + 1
      // La ventana conserva su fin original: contar una peticion no la alarga.
      const resetAt = current?.resetAt ?? nowSec + config.windowSec
      const record: RateLimitWindow = { count: nextAttempts, resetAt }
      try {
        await c.env.KV.put(kvKey, JSON.stringify(record), {
          expiration: Math.max(resetAt, nowSec + KV_MIN_EXPIRATION_SEC),
        })
      } catch (error) {
        logWarn('rate_limit_kv_write_failed', {
          requestId: c.get('requestId'),
          keyPrefix: config.keyPrefix,
          error: error instanceof Error ? error.message : 'unknown',
        })
      }
      c.res.headers.set('X-RateLimit-Limit', String(config.maxAttempts))
      c.res.headers.set('X-RateLimit-Remaining', String(Math.max(0, config.maxAttempts - nextAttempts)))
      return
    }

    if (mode === 'errors-only' && status >= 200 && status < 300) {
      try {
        await c.env.KV.delete(kvKey)
      } catch (error) {
        logWarn('rate_limit_kv_delete_failed', {
          requestId: c.get('requestId'),
          keyPrefix: config.keyPrefix,
          error: error instanceof Error ? error.message : 'unknown',
        })
      }
    }
  }
}
