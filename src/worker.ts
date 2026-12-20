import type { InferEnv } from 'cf/config'
import type config from '../cloudflare.config'
import { handle } from '../projects/fandango/api/index.js'

type Env = InferEnv<typeof config.worker>

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/fandango/api/')) {
      const key = request.headers.get('CF-Connecting-IP') ?? 'local'
      const limit = await env.SEAT_LOOKUPS.limit({key})
      if (!limit.success) return Response.json({error:'Too many checks. Please wait five minutes.'}, {status:429})
      return handle(request)
    }
    return new Response('Page not found', {status:404})
  }
}
