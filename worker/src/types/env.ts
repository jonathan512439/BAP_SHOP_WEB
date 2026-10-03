// ============================================================
// Tipos del entorno del Worker (Cloudflare Bindings)
// Refleja exactamente los bindings declarados en wrangler.toml
// ============================================================

export interface Env {
  // D1 — Base de datos
  DB: D1Database

  // R2 — Almacenamiento de imágenes y snapshots del catálogo
  R2: R2Bucket

  // R2 privado — Backups de D1 (contiene datos personales; nunca exponer publicamente)
  BACKUPS?: R2Bucket

  // Rate limiting nativo de Workers (atomico por ubicacion)
  LOGIN_RATE_LIMITER?: RateLimit
  ORDERS_RATE_LIMITER?: RateLimit

  // KV — Rate limiting (best-effort, eventual consistency entre POPs)
  KV: KVNamespace

  // Variables de entorno
  ENVIRONMENT: 'development' | 'staging' | 'production'
  R2_PUBLIC_DOMAIN: string    // ej: "assets.bapshop.com"
  STORE_DOMAIN: string        // ej: "bapshop.com"
  ADMIN_DOMAIN: string        // ej: "admin.bapshop.com"
  ASSET_FALLBACK_ORIGIN?: string // ej: "https://api.bab-shop.com" (solo staging)
  SESSION_IP_MODE?: 'strict' | 'subnet' | 'off'

  // Secretos (definidos en .dev.vars o wrangler secret)
  ADMIN_PEPPER: string        // Pepper para PBKDF2-SHA256 del hash de contraseñas
  TURNSTILE_SECRET: string    // Secret key de Cloudflare Turnstile
  TURNSTILE_SECRET_ADMIN?: string
  TURNSTILE_SECRET_STORE?: string
}

// Tipo de contexto de Hono con el entorno tipado
export type HonoEnv = {
  Bindings: Env
  Variables: {
    adminId: string
    adminUsername: string
    csrfToken: string
    sessionId: string
    requestId: string
  }
}
