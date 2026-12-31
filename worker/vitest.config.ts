import { cloudflareTest } from '@cloudflare/vitest-pool-workers'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: {
        configPath: './wrangler.jsonc',
      },
    }),
  ],
  test: {
    include: ['src/__tests__/**/*.test.ts'],
    // El test de catalogo con 100+ productos supera 15s cuando corre junto a toda la suite.
    testTimeout: 30_000,
  },
})
