// The route sits behind the existing Access application. A same-host fetch on
// a Workers Route forwards to its proxied Tunnel origin.
const heartbeat = '/__fargate/heartbeat'
const script = '/__fargate/heartbeat.js'
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
const heartbeatScript = `
  function touch() {
    if (document.visibilityState === 'visible')
      fetch('/__fargate/heartbeat', { method: 'POST', credentials: 'same-origin' }).catch(() => {})
  }
  document.addEventListener('visibilitychange', touch)
  setInterval(touch, 240000)
`

function unavailable(request) {
  const html = request.method === 'GET' && request.headers.get('Accept')?.includes('text/html')
  if (!html) return new Response('接続準備中です。しばらくしてから再試行してください。', { status: 503, headers })
  return new Response('<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="8"><title>起動中</title><h1>演習環境を起動しています</h1><p>準備ができると、このページに演習画面が表示されます。</p></html>', {
    status: 503, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8', 'Retry-After': '8' },
  })
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const assertion = request.headers.get('Cf-Access-Jwt-Assertion')
    if (url.hostname !== env.HOSTNAME || !assertion) return new Response('Forbidden', { status: 403, headers })
    if (url.pathname === script) return new Response(heartbeatScript, { headers: { ...headers, 'Content-Type': 'text/javascript' } })
    if (url.pathname === heartbeat && (request.method !== 'POST' || request.headers.get('Origin') !== url.origin))
      return new Response('Forbidden', { status: 403, headers })

    async function touch() {
      const result = await fetch(env.WAKE_URL, {
        method: 'POST', headers: { 'Cf-Access-Jwt-Assertion': assertion }, redirect: 'error',
      })
      return result.ok
    }

    const navigation = request.headers.get('Accept')?.includes('text/html')
    const active = navigation || !['GET', 'HEAD'].includes(request.method)
    if (active && !await touch()) return new Response('起動受付に失敗しました。再試行してください。', { status: 503, headers })
    if (url.pathname === heartbeat) return new Response(null, { status: 204, headers })

    let response
    try { response = await fetch(request) } catch { /* Tunnel may still be starting. */ }
    if (!response || [502, 503, 504, 530].includes(response.status)) {
      if (!active) await touch()
      return unavailable(request)
    }
    if (response.ok && response.headers.get('Content-Type')?.includes('text/html')) {
      return new HTMLRewriter().on('head', { element(head) {
        head.append('<script defer src="/__fargate/heartbeat.js"></script>', { html: true })
      } }).transform(response)
    }
    return response
  },
}
