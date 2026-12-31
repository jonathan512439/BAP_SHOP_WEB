import type { Context } from 'hono'
import type { HonoEnv } from '../types/env'

/**
 * IP real del cliente. Cloudflare siempre envia CF-Connecting-IP en produccion;
 * X-Forwarded-For lo controla el cliente, asi que solo se acepta en desarrollo local.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getClientIp(c: Context<HonoEnv, any>): string | null {
  const cfIp = c.req.header('CF-Connecting-IP')?.trim()
  if (cfIp) return cfIp

  if (c.env.ENVIRONMENT === 'development') {
    return c.req.header('X-Forwarded-For')?.split(',')[0]?.trim() || null
  }

  return null
}
