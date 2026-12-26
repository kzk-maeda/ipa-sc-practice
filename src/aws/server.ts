import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { serve } from '@hono/node-server'
import { app } from '../index'
import { pruneAi } from '../ai/store'
import type { AppEnv } from '../auth/access'
import { PgDatabase } from './postgres'
import { required, runtimePool } from './connection'
import { strandsReview } from './strands-review'
import { bedrockBindings } from './bedrock'
import { scheduleDailyCleanup } from './retention'

const root = resolve('public')
const mime: Record<string, string> = {
  '.webmanifest': 'application/manifest+json', '.png': 'image/png',
  '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp',
  '.wasm': 'application/wasm',
}
const pool = runtimePool()
const db = new PgDatabase(pool)
const hostname = required('APP_HOSTNAME')
const env: AppEnv['Bindings'] = {
  APP_ENV: 'aws', APP_HOSTNAME: hostname,
  CF_ACCESS_ISSUER: required('CF_ACCESS_ISSUER'), CF_ACCESS_AUD: required('CF_ACCESS_AUD'),
  ...bedrockBindings(required('AWS_REGION'), process.env.BEDROCK_FALLBACK, process.env.BEDROCK_WEB_SEARCH === 'true'),
  REVIEW_INFERENCE: process.env.STRANDS_REVIEW === 'true' ? strandsReview(required('AWS_REGION')) : undefined,
  AI_MONTHLY_BUDGET_USD: process.env.AI_MONTHLY_BUDGET_USD,
  AI_DAILY_LIMIT: process.env.AI_DAILY_LIMIT,
  DB: db, ASSETS: { async fetch(request: Request) {
    const path = resolve(root, '.' + new URL(request.url).pathname)
    if (!path.startsWith(root + sep)) return new Response(null, { status: 404 })
    try {
      return new Response(new Uint8Array(await readFile(path)), {
        headers: { 'Content-Type': mime[extname(path)] || 'application/octet-stream' },
      })
    } catch { return new Response(null, { status: 404 }) }
  } },
}
const server = serve({ hostname: '127.0.0.1', port: 8080, fetch(request) {
  const url = new URL(request.url)
  if (url.host !== hostname) return new Response(null, { status: 403 })
  // cloudflared terminates HTTPS and forwards HTTP over the task's loopback interface.
  url.protocol = 'https:'
  return app.fetch(new Request(url, request), env)
} })
// Catch up if the service was asleep during its scheduled retention cleanup.
if (process.env.PRUNE_ON_START === 'true') {
  void pruneAi(db, Date.now()).catch(() => console.error('AI retention cleanup failed'))
}
const stopCleanup = scheduleDailyCleanup(() => pruneAi(db, Date.now()))
process.once('SIGTERM', () => {
  stopCleanup()
  server.close(() => void pool.end())
})
