import { bindings, defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'tsoria-com',
    compatibilityDate: '2026-12-20',
    entrypoint: './src/worker.ts',
    workersDev: true,
    env: {
      SEAT_LOOKUPS: bindings.rateLimit({namespace:'1001', simple:{limit:100, period:60}})
    },
    assets: { htmlHandling: 'auto-trailing-slash' },
    observability: {
      enabled: true,
      redactQueryString: true,
      headSamplingRate: 0.05,
      traces: { enabled: true, headSamplingRate: 0.01 }
    }
  }
})
