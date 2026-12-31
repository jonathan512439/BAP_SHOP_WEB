import type { MiddlewareHandler } from 'hono'
import type { HonoEnv } from '../types/env'
import { logError } from '../lib/logger'

// Hosts publicos donde un Worker en modo "development" nunca deberia responder.
const PUBLIC_HOST_PATTERNS = [/\.workers\.dev$/i, /(^|\.)bab-shop\.com$/i]

/**
 * Bloquea el Worker si se desplego por error sin `--env` (ENVIRONMENT=development)
 * y esta recibiendo trafico publico. En ese modo el CORS admite localhost, el login
 * devuelve informacion de depuracion y las cookies no son Secure.
 */
export const environmentGuard = (): MiddlewareHandler<HonoEnv> => {
  return async (c, next) => {
    if (c.env.ENVIRONMENT === 'development') {
      const hostname = new URL(c.req.url).hostname
      if (PUBLIC_HOST_PATTERNS.some((pattern) => pattern.test(hostname))) {
        logError('environment_guard_blocked', { hostname })
        return c.json({ success: false, error: 'Servicio no disponible' }, 503)
      }
    }

    await next()
  }
}
