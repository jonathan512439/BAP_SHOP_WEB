import { afterEach, describe, expect, it, vi } from 'vitest'
import { expectedTurnstileHostnames, verifyTurnstileDetailed } from '../lib/turnstile'

function mockSiteverify(payload: unknown, status = 200) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify(payload), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  )
}

describe('verifyTurnstileDetailed', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('acepta un token valido y envia la IP del cliente', async () => {
    const fetchSpy = mockSiteverify({ success: true, hostname: 'bab-shop.com' })

    const result = await verifyTurnstileDetailed('token', 'secret', {
      remoteIp: '203.0.113.7',
      expectedHostnames: ['bab-shop.com'],
    })

    expect(result).toEqual({ success: true, hostname: 'bab-shop.com', errorCodes: [] })
    const body = fetchSpy.mock.calls[0][1]?.body as FormData
    expect(body.get('remoteip')).toBe('203.0.113.7')
  })

  it('clasifica un secreto invalido como error de configuracion', async () => {
    // Cloudflare devuelve HTTP 400 en este caso (comprobado contra siteverify real).
    mockSiteverify({ success: false, 'error-codes': ['invalid-input-secret'] }, 400)

    const result = await verifyTurnstileDetailed('token', 'secret-malo')

    expect(result).toEqual({ success: false, reason: 'config', errorCodes: ['invalid-input-secret'] })
  })

  it('clasifica un token vencido o reutilizado como error de token', async () => {
    mockSiteverify({ success: false, 'error-codes': ['timeout-or-duplicate'] })

    const result = await verifyTurnstileDetailed('token', 'secret')

    expect(result).toEqual({ success: false, reason: 'token', errorCodes: ['timeout-or-duplicate'] })
  })

  it('no llama a Cloudflare si falta el secreto', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    const result = await verifyTurnstileDetailed('token', undefined)

    expect(result).toMatchObject({ success: false, reason: 'config' })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('marca como no disponible un fallo HTTP o de red', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Bad gateway', { status: 502 }))
    expect(await verifyTurnstileDetailed('token', 'secret')).toMatchObject({ success: false, reason: 'unavailable' })

    vi.restoreAllMocks()
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network down'))
    expect(await verifyTurnstileDetailed('token', 'secret')).toMatchObject({ success: false, reason: 'unavailable' })
  })
})

describe('expectedTurnstileHostnames', () => {
  it('incluye el dominio con y sin www', () => {
    expect(expectedTurnstileHostnames('bab-shop.com')).toEqual(['bab-shop.com', 'www.bab-shop.com'])
    expect(expectedTurnstileHostnames('https://www.bab-shop.com/')).toEqual(['www.bab-shop.com', 'bab-shop.com'])
    expect(expectedTurnstileHostnames('localhost:5173')).toEqual(['localhost', 'www.localhost'])
    expect(expectedTurnstileHostnames('')).toEqual([])
  })
})
