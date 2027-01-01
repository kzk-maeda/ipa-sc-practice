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
  fetch(request: Request, env: AppEnv['Bindings'], ctx: ExecutionContext) {
    const mode = request.headers.get('X-Test-AI')
    if (mode === 'written') {
      const tutor: ErgoInference = async (_instructions, input) => {
        const section = JSON.parse(input).設問別の答案[0]
        const field = section.小問別の答案[0]
        const answer = '**設問' + section.設問 + ' ' + field.欄名 + '**\n\n入力した記号は「' + field.答案 + '」です。'
        return { answer, usage: { input: 120, output: 60 }, incomplete: false }
      }
      return app.fetch(request, { ...env, AI_MODE: 'ergo', ERGO_INFERENCE: tutor }, ctx)
    }
    if (mode === 'math') {
      const explain: ErgoInference = async (_instructions, _input, _limit, _signal, onDelta) => {
        const chunks = ['利用率を \\(\\rho\\) とすると\n\\[\nW_q=\\fra', 'c{\\rho}{\\mu(1-\\rho)}\n\\]', '\nとなります。']
        for (const chunk of chunks) await onDelta?.(chunk)
        return { answer: chunks.join(''), usage: { input: 80, output: 60 }, incomplete: false }
      }
      return app.fetch(request, { ...env, AI_MODE: 'ergo', ERGO_INFERENCE: explain }, ctx)
    }
    if (mode === 'words') {
      const generate: ErgoInference = async (_instructions, input) => {
        const { words } = JSON.parse(input)
        if (!words) return {
          answer: 'RAは申請者の **本人確認** を行います。CAは証明書に **電子署名** を付けて発行します。',
          usage: { input: 100, output: 60 }, incomplete: false,
        }
        await new Promise(resolve => setTimeout(resolve, 1800))
        const cards = words.map(({ id }: { id: number }) => ({
          id, fullName: 'Registration Authority', definition: '証明書の申請者を確認し、承認する機関。',
          tip: '発行するのはCA', category: 'auth_crypto', importance: 3, reason: '直接問われる',
        }))
        return { answer: JSON.stringify({ cards }), usage: { input: 500, output: 100 }, incomplete: false }
      }
      return app.fetch(request, { ...env, AI_MODE: 'ergo', ERGO_INFERENCE: generate }, ctx)
    }
    if (mode === 'review') {
      return app.fetch(request, {
        ...env, AI_MODE: 'ergo', ERGO_INFERENCE: infer,
        REVIEW_INFERENCE: async (_input, tools, _signal, record) => {
          tools.getProgress()
          const practice = tools.listReviewItems().find(q => q.title.includes('登録時の身元確認'))
          const lesson = tools.findLessons().find(l => l.current)
          await record({ input: 1000, output: 200 })
          await new Promise(resolve => setTimeout(resolve, 2400))
          await record({ input: 2000, output: 200 })
          return { practice: practice?.id ?? '', lesson: lesson?.id ?? '', advice: '本人確認の手順を整理しましょう。' }
        },
      }, ctx)
    }
    if (mode === 'web') {
      const search: ErgoInference = async (...args) => ({
        ...await infer(...args),
        web: { calls: 1, sources: [{ title: 'IPA 試験情報', url: 'https://www.ipa.go.jp/shiken/' }] },
      })
      return app.fetch(request, { ...env, AI_MODE: 'ergo', ERGO_INFERENCE: infer, ERGO_WEB_INFERENCE: search }, ctx)
    }
    if (mode === 'stream' || mode === 'delayed') {
      const delayed: ErgoInference = async (...args) => {
        await args[4]?.('回答を準備中です。')
        await new Promise(resolve => setTimeout(resolve, 3000))
        return infer(...args)
      }
      return app.fetch(request, { ...env, AI_MODE: 'ergo', ERGO_INFERENCE: mode === 'stream' ? infer : delayed }, ctx)
    }
    return app.fetch(request, env, ctx)
  },
}
