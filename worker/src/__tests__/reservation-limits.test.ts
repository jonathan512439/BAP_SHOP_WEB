import { env } from 'cloudflare:test'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { nowISO } from '@bap-shop/shared'
import worker from '../index'
import {
  addReservedItemsForIp,
  countPendingOrdersForPhone,
  getReservedItemsForIp,
  MAX_PENDING_ORDERS_PER_PHONE,
} from '../lib/reservation-limits'
import type { Env as WorkerEnv } from '../types/env'
import { cleanupTestDb, setupTestDb } from './setup'

describe('Limites de reserva', () => {
  beforeAll(async () => {
    await setupTestDb()

    const now = nowISO()
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString()
    const past = new Date(Date.now() - 60 * 60 * 1000).toISOString()

    await env.DB.prepare(
      `INSERT INTO orders
        (id, order_code, customer_name, customer_phone, status, subtotal, discount, total, created_at, updated_at, expires_at)
       VALUES
        ('limit-1', 'BAP-LIMIT-0001', 'Cliente', '+591 7111-2222', 'pending', 1000, 0, 1000, ?, ?, ?),
        ('limit-2', 'BAP-LIMIT-0002', 'Cliente', '(591) 71112222', 'pending', 1000, 0, 1000, ?, ?, ?),
        ('limit-3', 'BAP-LIMIT-0003', 'Cliente', '59171112222', 'pending', 1000, 0, 1000, ?, ?, ?),
        ('limit-4', 'BAP-LIMIT-0004', 'Cliente', '59171112222', 'confirmed', 1000, 0, 1000, ?, ?, ?)`
    ).bind(now, now, future, now, now, future, now, now, past, now, now, future).run()
  })

  afterAll(async () => {
    await cleanupTestDb()
  })

  it('cuenta pedidos pendientes vigentes del mismo telefono sin importar el formato', async () => {
    // limit-3 esta vencido y limit-4 confirmado: no cuentan.
    expect(await countPendingOrdersForPhone(env.DB, '591-7111-2222', nowISO())).toBe(2)
    expect(await countPendingOrdersForPhone(env.DB, '70000000', nowISO())).toBe(0)
  })

  it('acumula articulos reservados por IP en KV', async () => {
    expect(await getReservedItemsForIp(env.KV, '203.0.113.10')).toBe(0)
    await addReservedItemsForIp(env.KV, '203.0.113.10', 3, 60)
    await addReservedItemsForIp(env.KV, '203.0.113.10', 2, 60)
    expect(await getReservedItemsForIp(env.KV, '203.0.113.10')).toBe(5)
  })

  it('rechaza carritos con articulos repetidos antes de verificar Turnstile', async () => {
    const productId = '11111111-1111-4111-8111-111111111111'
    const response = await worker.fetch(
      new Request('http://localhost/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.20' },
        body: JSON.stringify({
          customerName: 'Cliente Prueba',
          customerPhone: '70000009',
          turnstileToken: 'token',
          items: [{ productId }, { productId }],
        }),
      }),
      env as unknown as WorkerEnv,
      {} as ExecutionContext
    )

    expect(response.status).toBe(400)
  })

  it('el limite por telefono es de dos pedidos pendientes', () => {
    expect(MAX_PENDING_ORDERS_PER_PHONE).toBe(2)
  })
})
