import type { InferEnv } from 'cf/config'
import type config from '../cloudflare.config'
import { handle } from '../projects/fandango/api/index.js'

type Env = InferEnv<typeof config.worker>

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    // Resolve direct visits and reloads without sending the browser to another URL.
    if (url.pathname === '/fandango' || /^\/fandango\/(movie|theater)\/[a-z0-9-]{1,250}\/?$/.test(url.pathname)) {
      return env.ASSETS.fetch(new URL('/fandango/',url))
    }
    if (url.pathname.startsWith('/fandango/api/')) {
      // Only these site origins may read the API from the GitHub Pages fallback.
      const origin=request.headers.get('Origin')
      const fallback=url.hostname==='tsoria-com.tsoria.workers.dev' &&
        (origin==='https://tsoria.com'||origin==='https://www.tsoria.com')
      const cors=(response: Response)=>{
        if(fallback&&origin){
          response.headers.set('Access-Control-Allow-Origin',origin)
          response.headers.set('Access-Control-Allow-Headers','X-SeatScout')
          response.headers.set('Access-Control-Allow-Methods','GET')
          response.headers.set('Access-Control-Max-Age','3600')
          response.headers.set('Vary','Origin')
        }
        return response
      }
      if(fallback&&request.method==='OPTIONS')return cors(new Response(null,{status:204}))
      const key = request.headers.get('CF-Connecting-IP') ?? 'local'
      const limit = await env.SEAT_LOOKUPS.limit({key})
      if (!limit.success) return cors(Response.json({error:'Too many checks. Please wait five minutes.'}, {status:429}))
      return cors(await handle(request,fallback))
    }
    return new Response('Page not found', {status:404})
  }
}
