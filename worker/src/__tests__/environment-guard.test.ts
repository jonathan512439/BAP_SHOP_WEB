import { env } from 'cloudflare:test'
import { describe, expect, it } from 'vitest'
import worker from '../index'
import type { Env as WorkerEnv } from '../types/env'

const call = (url: string, environment: WorkerEnv['ENVIRONMENT']) =>
  worker.fetch(new Request(url), { ...(env as unknown as WorkerEnv), ENVIRONMENT: environment }, {} as ExecutionContext)

describe('environmentGuard', () => {
  it('bloquea un worker en modo development expuesto en workers.dev o en el dominio publico', async () => {
    expect((await call('https://bap-shop-worker.cuenta.workers.dev/health', 'development')).status).toBe(503)
    expect((await call('https://api.bab-shop.com/health', 'development')).status).toBe(503)
  })

  it('permite development en local y production en el dominio publico', async () => {
    expect((await call('http://localhost:8787/health', 'development')).status).toBe(200)
    expect((await call('https://api.bab-shop.com/health', 'production')).status).toBe(200)
  })
})
