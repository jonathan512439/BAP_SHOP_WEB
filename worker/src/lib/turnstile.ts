import { logError, logWarn, serializeError } from './logger'

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

// Codigos documentados por Cloudflare para /siteverify.
const CONFIG_ERROR_CODES = new Set(['missing-input-secret', 'invalid-input-secret'])
const TOKEN_ERROR_CODES = new Set(['missing-input-response', 'invalid-input-response', 'timeout-or-duplicate', 'bad-request'])

export type TurnstileFailureReason = 'config' | 'token' | 'unavailable'

export type TurnstileResult =
  | { success: true; hostname: string | null; errorCodes: string[] }
  | { success: false; reason: TurnstileFailureReason; errorCodes: string[] }

type TurnstileContext = {
  requestId?: string
  source?: string
  environment?: string
  remoteIp?: string | null
  expectedHostnames?: string[]
}

type SiteverifyPayload = {
  success: boolean
  hostname?: string
  action?: string
  ['error-codes']?: string[]
}

function classifyErrorCodes(errorCodes: string[]): TurnstileFailureReason {
  if (errorCodes.some((code) => CONFIG_ERROR_CODES.has(code))) return 'config'
  if (errorCodes.some((code) => TOKEN_ERROR_CODES.has(code))) return 'token'
  return 'unavailable'
}

/**
 * Verifica un token de Turnstile contra la API de Cloudflare y clasifica el fallo:
 * - config: el secreto del Worker no es valido (problema del servidor, no del cliente)
 * - token: token vencido, reutilizado o invalido (el cliente debe repetir la verificacion)
 * - unavailable: Cloudflare no respondio correctamente
 */
export async function verifyTurnstileDetailed(
  token: string,
  secret: string | undefined,
  context: TurnstileContext = {}
): Promise<TurnstileResult> {
  const logContext = {
    requestId: context.requestId,
    source: context.source,
    environment: context.environment,
  }

  if (!secret?.trim()) {
    logError('turnstile_secret_missing', logContext)
    return { success: false, reason: 'config', errorCodes: ['missing-input-secret'] }
  }

  try {
    const formData = new FormData()
    formData.append('secret', secret.trim())
    formData.append('response', token)
    if (context.remoteIp) {
      formData.append('remoteip', context.remoteIp)
    }

    const response = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      body: formData,
    })

    // Cloudflare responde HTTP 400 con error-codes (por ejemplo invalid-input-secret):
    // hay que leer el cuerpo tambien en errores para clasificar bien el motivo.
    const payload = await response.json<SiteverifyPayload>().catch(() => null)
    if (!payload) {
      logWarn('turnstile_http_error', { ...logContext, status: response.status })
      return { success: false, reason: 'unavailable', errorCodes: [] }
    }

    const errorCodes = payload['error-codes'] ?? []

    if (payload.success !== true) {
      const reason = classifyErrorCodes(errorCodes)
      const log = reason === 'config' ? logError : logWarn
      log('turnstile_validation_failed', { ...logContext, reason, errorCodes })
      return { success: false, reason, errorCodes }
    }

    const hostname = payload.hostname ?? null
    const expectedHostnames = context.expectedHostnames ?? []
    if (hostname && expectedHostnames.length > 0 && !expectedHostnames.includes(hostname)) {
      // Solo se registra: bloquear aqui podria romper el checkout si el widget
      // tiene hostnames adicionales configurados en el panel de Turnstile.
      logWarn('turnstile_hostname_mismatch', { ...logContext, hostname, expectedHostnames })
    }

    return { success: true, hostname, errorCodes }
  } catch (error) {
    logWarn('turnstile_request_failed', {
      ...logContext,
      error: serializeError(error, context.environment !== 'production'),
    })
    return { success: false, reason: 'unavailable', errorCodes: [] }
  }
}

/**
 * Variante booleana para los llamadores que no necesitan el motivo del fallo.
 */
export async function verifyTurnstile(
  token: string,
  secret: string | undefined,
  context: TurnstileContext = {}
): Promise<boolean> {
  const result = await verifyTurnstileDetailed(token, secret, context)
  return result.success
}

/**
 * Hostnames esperados para un dominio configurado (con y sin www).
 */
export function expectedTurnstileHostnames(domain: string | undefined): string[] {
  const host = (domain ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/:\d+$/, '')
  if (!host) return []
  return host.startsWith('www.') ? [host, host.slice(4)] : [host, `www.${host}`]
}
