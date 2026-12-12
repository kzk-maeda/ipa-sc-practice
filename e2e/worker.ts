import type { ErgoInference } from '../src/ai/config'
import type { AppEnv } from '../src/auth/access'
import { app } from '../src/index'

const infer: ErgoInference = async (_instructions, _input, _limit, _signal, onDelta) => {
  const chunks = [
    '正答は **ウの ',
    '6000 番地** です。\n\n| 参照 | 4000番地 | 5000番地 | 6000番地 | 7000番地 | 動作 |\n',
    '|---|---:|---:|---:|---:|---|\n| 4 | 5 | 6 | **4** | 1 | 最も古い3を置き換え |',
    '\n\n<script>学習メモ</script>',
  ]
  for (const chunk of chunks) await onDelta?.(chunk)
  return { answer: chunks.join(''), usage: { input: 1000, output: 2000 }, incomplete: false }
}

export default {
  fetch(request: Request, env: AppEnv['Bindings']) {
    if (request.headers.get('X-Test-AI') === 'stream') {
      return app.fetch(request, { ...env, AI_MODE: 'ergo', ERGO_INFERENCE: infer })
    }
    return app.fetch(request, env)
  },
}
