import type { Context } from 'hono'
import type { HonoEnv } from '../types/env'
import { rebuildCatalogSnapshots } from './catalog-builder'
import { markCatalogDirty } from './catalog-dirty'
import { logError, serializeError } from './logger'
import { upsertSetting } from './settings'

type RefreshContext = Record<string, string | null | undefined> & { event: string }

/**
 * Reconstruye el catalogo publico evitando perder cambios concurrentes:
 * la marca "dirty" se limpia ANTES de reconstruir. Si otra mutacion ocurre durante
 * la reconstruccion, vuelve a marcarla y el cron la recoge. Si falla, se re-marca.
 */
export async function rebuildCatalogClearingDirtyFirst(env: HonoEnv['Bindings']): Promise<void> {
  await upsertSetting(env.DB, 'catalog_dirty', '0')
  try {
    await rebuildCatalogSnapshots(env.DB, env.R2, env.R2_PUBLIC_DOMAIN)
  } catch (error) {
    await markCatalogDirty(env.DB)
    throw error
  }
}

async function refreshCatalog(c: Context<HonoEnv>, context: RefreshContext): Promise<void> {
  try {
    await rebuildCatalogClearingDirtyFirst(c.env)
  } catch (error) {
    logError('catalog_rebuild_after_mutation_failed', {
      requestId: c.get('requestId'),
      ...context,
      error: serializeError(error, c.env.ENVIRONMENT !== 'production'),
    })

    try {
      await markCatalogDirty(c.env.DB)
    } catch (dirtyError) {
      logError('catalog_dirty_mark_failed', {
        requestId: c.get('requestId'),
        ...context,
        error: serializeError(dirtyError, c.env.ENVIRONMENT !== 'production'),
      })
    }
  }
}

/**
 * Programa la reconstruccion del catalogo sin bloquear la respuesta HTTP.
 */
export function queueCatalogRefresh(c: Context<HonoEnv>, context: RefreshContext): void {
  const task = refreshCatalog(c, context)
  if (c.executionCtx && typeof c.executionCtx.waitUntil === 'function') {
    c.executionCtx.waitUntil(task)
    return
  }
  void task
}
