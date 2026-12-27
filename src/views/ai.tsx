import { reviewPrompt, type ReviewPlan } from '../ai/recommend'
import type { AiPanel } from '../ai/ask'
import { historyLimit, maxBookletText, maxQuestionLength, presetQuestions } from '../ai/config'
import { renderAnswer } from '../ai/markdown'
import type { WebEvidence } from '../ai/web'
import { questionMicros, usd, type AiCosts } from '../ai/pricing'
import { stubReply } from '../ai/stub'
import type { ExamForm, Item } from '../corpus/catalog'

export function Answer({ text, web, plan }: { text: string; web?: WebEvidence; plan?: ReviewPlan }) {
  return <div class="ai-answer" dangerouslySetInnerHTML={{ __html: renderAnswer(text, web, plan) }} />
}

function Costs({ costs, draft }: { costs?: AiCosts; draft: string }) {
  return <div class="ai-costs" data-ai-costs={costs && JSON.stringify(costs)}>
    <dl aria-label="AIの推論費用（米ドル）">
      <div><dt>次の質問</dt><dd data-next-cost>{usd(costs && questionMicros(costs.quote, draft))}</dd></div>
      <div><dt>今月の累計</dt><dd data-month-cost>{usd(costs?.monthly?.total)}</dd></div>
      <div><dt>月末の予測</dt><dd data-forecast-cost>{usd(costs?.monthly?.forecast)}</dd></div>
    </dl>
    {costs?.quote.webSearchMicros && <p>必要に応じてWeb検索を使います。検索料は1回につき {usd(costs.quote.webSearchMicros)} です。</p>}
    <details>
      <summary>推論費用の計算方法（USD）</summary>
      <p>次の質問は、問題文と会話履歴を含め、回答が最大の長さになる場合を想定した高めの見積もりです。未入力時は定型質問のうち最も高い金額を表示します。</p>
      {costs?.quote.webSearchMicros && <p>次の質問の見積もりには検索料と検索結果の入力分を含みません。今月の累計と予測には、回答で報告された検索回数に応じた料金を含みます。</p>}
      {costs?.quote.fallback && <p>代替モデルの利用時に備え、次の質問には両モデルで高い方の見積もりを表示します。</p>}
      <p>今月の累計は、日本時間で今月に送信して回答を受け取った分の概算です。通常の質問で使用量が不明な場合は見積もりを使います。復習提案は途中で失敗した分も含め、使用量が判明した推論だけを計上します。月末の予測は、今日までの1日平均を今月の日数で換算したものです。実際の請求額とは異なる場合があります。</p>
    </details>
  </div>
}

function BookletInput({ exam, item }: { exam: ExamForm; item: Item }) {
  const samePage = exam.items.filter(other => other.page === item.page)
  return <details class="ai-booklet">
    <summary>問{item.number}の問題文 <span role="status" data-scan-status>入力してください</span></summary>
    <label for="ai-booklet">問題文と選択肢（{maxBookletText}字まで）</label>
    <textarea id="ai-booklet" name="bookletText" rows={4} maxlength={maxBookletText} required></textarea>
    <p>図表や数式の読み取りに誤りがあれば修正してください。質問を送ると、この内容もAIに送信されます。</p>
    <button type="button" class="secondary" data-scan hidden data-count={samePage.length}
      data-index={samePage.indexOf(item)}>問{item.number}を端末で読み取る</button>
  </details>
}

function ChatIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M7 18 3 21V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4Z" />
    <path d="M8 9h8M8 13h5" />
  </svg>
}

export function AiSection({ ai, exam, item, url }: { ai: AiPanel; exam: ExamForm; item: Item; url: string }) {
  const last = ai.mode === 'stub' ? undefined : ai.turns.at(-1)
  const draft = last?.state === 'failed' && last.purpose === 'explanation' ? last.question : ''
  return <section id="ai" class="ai-section" aria-label="AI解説">
    <button type="button" data-chat-open hidden aria-haspopup="dialog" aria-expanded="false">
      <ChatIcon />AI解説を開く
    </button>
    <div class="chat-panel">
      <div class="ai-heading">
        <ChatIcon />
        <h3 id="ai-title">問{item.number}のAI解説</h3>
        {ai.mode === 'stub' ? <span>ローカルスタブ</span> :
          <form data-ai-clear method="post" action={`${url}/ai/clear`} hidden={!ai.turns.length}>
            <button type="submit" aria-label="この問題の会話を削除" title="この問題の会話を削除">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                <path d="M3 6h18m-12 0V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7" />
              </svg>
            </button>
          </form>}
        <div class="chat-tools">
          <button type="button" data-expand aria-label="最大化" title="最大化" aria-pressed="false">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6" />
            </svg>
          </button>
          <button type="button" data-close aria-label="AI解説を閉じる" title="閉じる">×</button>
        </div>
      </div>
      {ai.mode === 'stub' ? <>
        <form method="post" action={`${url}/ai`} class="ai-prompts">
          <button class="secondary" type="submit" name="prompt" value="reason">なぜこの選択肢？</button>
          <button class="secondary" type="submit" name="prompt" value="approach">解き方の考え方</button>
        </form>
        {ai.hint && item.format === 'text' && <Answer text={stubReply(item, ai.hint)} />}
      </> : <>
        <div class="chat-log">
          <div class="chat-welcome">
            <b>問{item.number}について、どこが気になりましたか？</b>
            <p>下の候補を選ぶか、質問を入力してください。</p>
          </div>
          <ol class="ai-turns" data-ai-turns={historyLimit} aria-label="この問題のAI会話">
            {ai.turns.map(turn => <li class="ai-turn" data-pending={turn.state === 'pending' ? turn.id : undefined}>
              <p><b>あなた</b> <span>{turn.question}</span></p>
              {turn.state === 'complete' ? <>
                <Answer text={turn.answer} web={turn.web} plan={turn.plan} />
                {!turn.plan?.fallback && <small>回答モデル　{turn.model}</small>}
              </> :
                <div class="ai-answer" role="status">{turn.state === 'pending' ? <>
                  {turn.purpose === 'review' ? '学習記録と教材を確認しています…' : 'AIが回答しています…'}<noscript><a href={`${url}#ai`}>回答を確認</a></noscript>
                </> : '回答を取得できませんでした。'}</div>}
            </li>)}
          </ol>
          <p class="ai-status" role="status">{ai.notice}</p>
          <details class="chat-estimates"><summary>推論費用</summary><Costs costs={ai.costs} draft={draft} /></details>
        </div>
        <form data-ai-form method="post" action={`${url}/ai`} enctype="multipart/form-data">
          <input type="hidden" name="clientRequestId" value={crypto.randomUUID()} />
          {item.format === 'booklet' && <BookletInput exam={exam} item={item} />}
          <fieldset>
            <div class="chat-input">
              <textarea aria-label="質問" name="question" rows={2} maxlength={maxQuestionLength}
                placeholder="質問を入力…" required>{draft}</textarea>
              <button type="submit" aria-label="質問する" title="質問する">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
                  stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V4m-7 7 7-7 7 7" /></svg>
              </button>
            </div>
            <div class="ai-prompts">
              <button class="secondary" type="submit" name="prompt" value="reason" data-question={presetQuestions.reason} formnovalidate>なぜこの選択肢？</button>
              <button class="secondary" type="submit" name="prompt" value="approach" data-question={presetQuestions.approach} formnovalidate>解き方の考え方</button>
              <button class="secondary" type="submit" name="prompt" value="alternatives" data-question={presetQuestions.alternatives} formnovalidate>ほかの選択肢との違い</button>
              {ai.reviewEstimate !== undefined && <button type="submit" class="secondary" name="prompt" value="review" formnovalidate
                title="この科目の学習記録と教材を使います。「今日は10分」などの希望も入力できます。"
                data-review-prompt={reviewPrompt}>履歴から次の復習を選ぶ</button>}
            </div>
          </fieldset>
        </form>
      </>}
    </div>
  </section>
}
