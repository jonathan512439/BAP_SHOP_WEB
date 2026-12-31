import { sha256 } from '../middleware/auth'

// ============================================================
// Limites anti-acaparamiento de inventario.
// Cada producto es una unidad unica: sin estos limites, pedidos anonimos
// podrian dejar todo el catalogo "reservado" durante horas.
// ============================================================

export const MAX_PENDING_ORDERS_PER_PHONE = 2
export const MAX_RESERVED_ITEMS_PER_IP = 10

const IP_COUNTER_PREFIX = 'resv:ip:'

// Quita espacios, guiones, parentesis, puntos y '+' para comparar telefonos.
const PHONE_DIGITS_SQL = `REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(customer_phone, ' ', ''), '-', ''), '(', ''), ')', ''), '.', ''), '+', '')`

export function phoneDigits(phone: string): string {
  return phone.replace(/\D/g, '')
}

export async function countPendingOrdersForPhone(db: D1Database, phone: string, nowIso: string): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM orders
       WHERE status = 'pending' AND expires_at > ? AND ${PHONE_DIGITS_SQL} = ?`
    )
    .bind(nowIso, phoneDigits(phone))
    .first<{ cnt: number }>()

  return row?.cnt ?? 0
}

async function ipCounterKey(ip: string): Promise<string> {
  // La IP se guarda hasheada: el contador no necesita conocer la IP real.
  return `${IP_COUNTER_PREFIX}${await sha256(ip)}`
}

/**
 * Articulos reservados recientemente desde esta IP. Es una aproximacion (KV no es
 * atomico): el limite real lo da la combinacion con el limite por telefono y el rate limit.
 */
export async function getReservedItemsForIp(kv: KVNamespace, ip: string): Promise<number> {
  try {
    const raw = await kv.get(await ipCounterKey(ip))
    const value = raw ? Number.parseInt(raw, 10) : 0
    return Number.isFinite(value) ? value : 0
  } catch {
    // Si KV falla no se bloquea la venta: el limite por telefono sigue activo.
    return 0
  }
}

export async function addReservedItemsForIp(
  kv: KVNamespace,
  ip: string,
  items: number,
  ttlMinutes: number
): Promise<void> {
  const key = await ipCounterKey(ip)
  const current = await getReservedItemsForIp(kv, ip)
  await kv.put(key, String(current + items), {
    // KV exige un TTL minimo de 60 segundos.
    expirationTtl: Math.max(60, Math.round(ttlMinutes * 60)),
  })
}
