import { reviewPrompt, type ReviewPlan } from '../ai/recommend'
import type { AiPanel } from '../ai/ask'
import { historyLimit, maxBookletText, maxQuestionLength, presetQuestions } from '../ai/config'
import { renderAnswer } from '../ai/markdown'
import type { WebEvidence } from '../ai/web'
import { stubReply } from '../ai/stub'
import type { ExamForm, Item } from '../corpus/catalog'

export function Answer({ text, web, plan }: { text: string; web?: WebEvidence; plan?: ReviewPlan }) {
  return <div class="ai-answer" dangerouslySetInnerHTML={{ __html: renderAnswer(text, web, plan) }} />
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
  const panel =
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
          <button type="button" data-close popovertarget="ai-window" popovertargetaction="hide" aria-label="AI解説を閉じる" title="閉じる">×</button>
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
        </div>
        <div class="chat-words" hidden>
          <button type="button" hidden data-word-selection>選択した語を候補に追加</button>
          <button type="button" class="secondary" data-view-words>単語候補を見る</button>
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
              {ai.canReview && <button type="submit" class="secondary" name="prompt" value="review" formnovalidate
                title="この科目の学習記録と教材を使います。「今日は10分」などの希望も入力できます。"
                data-review-prompt={reviewPrompt}>履歴から次の復習を選ぶ</button>}
            </div>
          </fieldset>
        </form>
      </>}
    </div>
  return <section id="ai" class="ai-section" aria-label="AI解説">
    <button type="button" data-chat-open popovertarget="ai-window" popovertargetaction="show" aria-haspopup="dialog">
      <ChatIcon />AI解説を開く
    </button>
    <div id="ai-window" class="chat-window" role="dialog" aria-labelledby="ai-title" popover="manual">
      {panel}
    </div>
  </section>
}
