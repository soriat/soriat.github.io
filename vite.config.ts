import { cpSync, existsSync, readdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { cloudflare } from '@cloudflare/vite-plugin'
import { defineConfig } from 'vite'

// Only web/ files get published. APIs and tests stay out of the asset directory.
const root = resolve('.generated')
rmSync(root, {recursive:true, force:true})
cpSync('homepage/public', root, {recursive:true})
for (const entry of readdirSync('projects', {withFileTypes: true})) {
  const dir = resolve('projects', entry.name, 'web')
  if (entry.isDirectory() && existsSync(dir)) {
    cpSync(dir, resolve(root, entry.name), {recursive:true})
  }
}

export default defineConfig({
  plugins: [cloudflare()],
  publicDir: root,
  build: { rollupOptions: { input: 'index.html' } }
})
