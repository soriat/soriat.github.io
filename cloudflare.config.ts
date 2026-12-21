import { bindings, defineConfig, triggers } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'tsoria-com',
    compatibilityDate: '2026-12-20',
    entrypoint: './src/worker.ts',
    workersDev: true,
    triggers: [
      triggers.fetch({pattern:'tsoria.com/*', zone:'tsoria.com'}),
      triggers.fetch({pattern:'www.tsoria.com/*', zone:'tsoria.com'})
    ],
    env: {
      ASSETS: bindings.assets(),
      SEAT_LOOKUPS: bindings.rateLimit({namespace:'1001', simple:{limit:100, period:60}})
    },
    assets: { htmlHandling: 'auto-trailing-slash', runWorkerFirst: ['/fandango'] },
    observability: {
      enabled: true,
      redactQueryString: true,
      headSamplingRate: 0.05,
      traces: { enabled: true, headSamplingRate: 0.01 }
    }
  }
})
