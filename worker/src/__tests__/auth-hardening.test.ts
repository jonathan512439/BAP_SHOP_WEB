import { env } from 'cloudflare:test'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { nowISO } from '@bap-shop/shared'
import worker from '../index'
import { generateCsrfToken, generateSessionToken } from '../lib/auth'
import type { Env as WorkerEnv } from '../types/env'
import { cleanupTestDb, setupTestDb } from './setup'

const productionEnv = (overrides: Partial<WorkerEnv> = {}) =>
  ({
    ...(env as unknown as WorkerEnv),
    ENVIRONMENT: 'production',
    STORE_DOMAIN: 'bab-shop.com',
    ADMIN_DOMAIN: 'admin.bab-shop.com',
    ...overrides,
  }) as WorkerEnv

describe('Endurecimiento de sesiones y CORS', () => {
  let sessionToken = ''

  beforeAll(async () => {
    await setupTestDb()
    const now = nowISO()
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString()
    const session = await generateSessionToken()
    sessionToken = session.token

    await env.DB.prepare(
      `INSERT INTO admins (id, username, password_hash, created_at) VALUES ('admin-hard', 'admin', 'x', ?)`
    ).bind(now).run()
    await env.DB.prepare(
      `INSERT INTO admin_sessions (id, admin_id, token_hash, csrf_token, ip_address, user_agent, created_at, expires_at)
       VALUES ('session-hard', 'admin-hard', ?, ?, '10.0.0.5', 'vitest', ?, ?)`
    ).bind(session.tokenHash, generateCsrfToken(), now, expiresAt).run()
  })

  afterAll(async () => {
    await env.DB.prepare('DROP TABLE IF EXISTS admin_sessions').run()
    await env.DB.prepare('DROP TABLE IF EXISTS admins').run()
    await cleanupTestDb()
  })

  const me = (ip: string, mode: WorkerEnv['SESSION_IP_MODE']) =>
    worker.fetch(
      new Request('https://api.bab-shop.com/auth/me', {
        headers: { Cookie: `bap_session=${sessionToken}`, 'CF-Connecting-IP': ip },
      }),
      productionEnv({ SESSION_IP_MODE: mode }),
      {} as ExecutionContext
    )

  it('modo subnet acepta la misma /24 y revoca la sesion desde otra red', async () => {
    expect((await me('10.0.0.77', 'subnet')).status).toBe(200)

    const stolen = await me('198.51.100.9', 'subnet')
    expect(stolen.status).toBe(401)

    const session = await env.DB.prepare('SELECT id FROM admin_sessions WHERE id = ?').bind('session-hard').first()
    expect(session).toBeNull()
  })

  it('la tienda publica no puede leer rutas de admin con credenciales', async () => {
    const fromStore = await worker.fetch(
      new Request('https://api.bab-shop.com/auth/me', { headers: { Origin: 'https://bab-shop.com' } }),
      productionEnv(),
      {} as ExecutionContext
    )
    expect(fromStore.headers.get('Access-Control-Allow-Origin')).toBeNull()

    const preflight = await worker.fetch(
      new Request('https://api.bab-shop.com/admin/products', {
        method: 'OPTIONS',
        headers: { Origin: 'https://bab-shop.com', 'Access-Control-Request-Method': 'GET' },
      }),
      productionEnv(),
      {} as ExecutionContext
    )
    expect(preflight.status).toBe(403)
  })

  it('el panel admin si puede usar las rutas de admin y la tienda las publicas', async () => {
    const fromAdmin = await worker.fetch(
      new Request('https://api.bab-shop.com/auth/me', { headers: { Origin: 'https://admin.bab-shop.com' } }),
      productionEnv(),
      {} as ExecutionContext
    )
    expect(fromAdmin.headers.get('Access-Control-Allow-Origin')).toBe('https://admin.bab-shop.com')

    const storePreflight = await worker.fetch(
      new Request('https://api.bab-shop.com/orders', {
        method: 'OPTIONS',
        headers: { Origin: 'https://bab-shop.com', 'Access-Control-Request-Method': 'POST' },
      }),
      productionEnv(),
      {} as ExecutionContext
    )
    expect(storePreflight.status).toBe(204)
  })
})
