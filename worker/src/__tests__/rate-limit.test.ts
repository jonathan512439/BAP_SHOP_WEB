import { env } from 'cloudflare:test'
import { Hono } from 'hono'
import { describe, expect, it } from 'vitest'
import { rateLimitMiddleware } from '../middleware'
import type { HonoEnv } from '../types/env'

describe('rateLimitMiddleware', () => {
  it('bloquea cuando el modo all supera el limite aunque las respuestas sean exitosas', async () => {
    const app = new Hono<HonoEnv>()

    app.post(
      '/limited',
      rateLimitMiddleware({
        keyPrefix: 'test:rl:all',
        maxAttempts: 2,
        windowSec: 60,
        mode: 'all',
        identity: 'ip',
      }),
      (c) => c.json({ success: true })
    )

    const request = () =>
      app.fetch(
        new Request('https://example.com/limited', {
          method: 'POST',
          headers: { 'CF-Connecting-IP': '203.0.113.10' },
        }),
        env,
        {} as ExecutionContext
      )

    expect((await request()).status).toBe(200)
    expect((await request()).status).toBe(200)
    expect((await request()).status).toBe(429)
  })

  it('en modo errors-only no penaliza respuestas exitosas', async () => {
    const app = new Hono<HonoEnv>()

    app.post(
      '/limited',
      rateLimitMiddleware({
        keyPrefix: 'test:rl:errors',
        maxAttempts: 1,
        windowSec: 60,
        mode: 'errors-only',
        identity: 'ip',
      }),
      (c) => c.json({ success: true })
    )

    const request = () =>
      app.fetch(
        new Request('https://example.com/limited', {
          method: 'POST',
          headers: { 'CF-Connecting-IP': '203.0.113.11' },
        }),
        env,
        {} as ExecutionContext
      )

    expect((await request()).status).toBe(200)
    expect((await request()).status).toBe(200)
  })

  const buildAllModeApp = (keyPrefix: string, maxAttempts: number, windowSec: number) => {
    const app = new Hono<HonoEnv>()
    app.post(
      '/limited',
      rateLimitMiddleware({ keyPrefix, maxAttempts, windowSec, mode: 'all', identity: 'ip' }),
      (c) => c.json({ success: true })
    )
    return (ip: string) =>
      app.fetch(
        new Request('https://example.com/limited', { method: 'POST', headers: { 'CF-Connecting-IP': ip } }),
        env,
        {} as ExecutionContext
      )
  }

  it('no alarga la ventana al contar peticiones nuevas', async () => {
    const request = buildAllModeApp('test:rl:fixed', 5, 15 * 60)
    const ip = '203.0.113.20'
    const key = `test:rl:fixed:ip:${ip}`
    const resetAt = Math.floor(Date.now() / 1000) + 120

    await env.KV.put(key, JSON.stringify({ count: 1, resetAt }))
    expect((await request(ip)).status).toBe(200)

    const stored = JSON.parse((await env.KV.get(key)) ?? '{}')
    expect(stored).toEqual({ count: 2, resetAt })
  })

  it('el 429 indica el tiempo restante real de la ventana', async () => {
    const request = buildAllModeApp('test:rl:retry', 2, 15 * 60)
    const ip = '203.0.113.21'
    const resetAt = Math.floor(Date.now() / 1000) + 90

    await env.KV.put(`test:rl:retry:ip:${ip}`, JSON.stringify({ count: 2, resetAt }))
    const res = await request(ip)

    expect(res.status).toBe(429)
    const retryAfter = Number(res.headers.get('Retry-After'))
    expect(retryAfter).toBeGreaterThan(0)
    expect(retryAfter).toBeLessThanOrEqual(90)
  })

  it('descarta ventanas vencidas y contadores en formato antiguo', async () => {
    const request = buildAllModeApp('test:rl:legacy', 2, 60)
    const nowSec = Math.floor(Date.now() / 1000)

    await env.KV.put('test:rl:legacy:ip:203.0.113.22', '999')
    expect((await request('203.0.113.22')).status).toBe(200)

    await env.KV.put('test:rl:legacy:ip:203.0.113.23', JSON.stringify({ count: 999, resetAt: nowSec - 1 }))
    expect((await request('203.0.113.23')).status).toBe(200)
  })
})
