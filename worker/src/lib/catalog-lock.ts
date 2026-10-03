const CATALOG_REBUILD_LOCK_KEY = 'catalog_rebuild_lock'
const CATALOG_REBUILD_LOCK_TTL_MS = 2 * 60 * 1000
const CATALOG_REBUILD_LOCK_RETRIES = 40
const CATALOG_REBUILD_LOCK_RETRY_DELAY_MS = 250

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

/**
 * Serializa las escrituras del snapshot publico usando D1 como coordinador.
 * La expiracion permite recuperar un bloqueo abandonado por un Worker detenido.
 */
export async function acquireCatalogRebuildLock(db: D1Database): Promise<string> {
  for (let attempt = 0; attempt <= CATALOG_REBUILD_LOCK_RETRIES; attempt += 1) {
    const now = Date.now()
    const expiresAt = now + CATALOG_REBUILD_LOCK_TTL_MS
    const token = `${expiresAt}:${crypto.randomUUID()}`
    const result = await db
      .prepare(
        `INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value
         WHERE CAST(settings.value AS INTEGER) <= ?`
      )
      .bind(CATALOG_REBUILD_LOCK_KEY, token, now)
      .run()

    if ((result.meta?.changes ?? 0) > 0) return token

    if (attempt < CATALOG_REBUILD_LOCK_RETRIES) {
      await delay(CATALOG_REBUILD_LOCK_RETRY_DELAY_MS)
    }
  }

  throw new Error('No se pudo adquirir el bloqueo de reconstruccion del catalogo')
}

export async function releaseCatalogRebuildLock(db: D1Database, token: string): Promise<void> {
  await db
    .prepare('DELETE FROM settings WHERE key = ? AND value = ?')
    .bind(CATALOG_REBUILD_LOCK_KEY, token)
    .run()
}
