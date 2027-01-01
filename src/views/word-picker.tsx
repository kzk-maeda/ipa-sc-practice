import { usd } from '../ai/pricing'
import type { ExamForm, Item } from '../corpus/catalog'
import { candidates } from '../vocabulary/candidates'
import { concept, importanceNames, type WordDraft } from '../vocabulary/store'

export function WordPicker({ exam, item, sessionId }: { exam: ExamForm; item: Item; sessionId: string }) {
  const samePage = exam.items.filter(q => q.page === item.page)
  return <details class="word-picker" id="add-words">
    <summary>単語帳に追加</summary>
    <form method="post" action="/words/registrations/preview" data-word-picker>
      <input type="hidden" name="sessionId" value={sessionId} />
      <input type="hidden" name="position" value={item.number} />
      <input type="hidden" name="version" value={exam.version} />
      <p>覚えたい語を選んでください。一度に8語まで追加できます。</p>
      {item.format === 'booklet' && <>
        <button type="button" hidden data-word-scan class="secondary"
          data-index={samePage.indexOf(item)} data-count={samePage.length}>この問題から単語を読み取る</button>
        <p aria-live="polite" data-word-scan-status>冊子を端末内で読み取ります。原本と照合し、読み違いは手入力で補ってください。</p>
      </>}
      <div class="word-options" data-word-options>
        {candidates(item).map(word => <label>
          <input type="checkbox" name="candidate" value={concept(word)} />
          <span><b>{word.term}</b>{word.sense && '（' + word.sense + '）'}
            <small>{word.location}　重要度 {importanceNames[word.importance]}</small>
          </span>
        </label>)}
      </div>
      <div data-word-excerpts hidden>
        <p>本文・解説から選んだ語</p>
        <div class="word-options"></div>
      </div>
      <button type="button" hidden data-word-selection class="secondary">選択した語を候補に追加</button>
      <div class="word-pair">
        <label>手入力で追加<input type="text" name="term" maxlength={80} placeholder="用語を入力" /></label>
        <label>文脈（任意）<input type="text" name="sense" maxlength={60} placeholder="例　IPv6" /></label>
      </div>
      <button type="submit">単語と費用を確認</button>
    </form>
    <div data-word-preview></div>
    <p aria-live="polite" data-word-progress></p>
    <div class="inline-actions"><a href="/words">単語帳を開く</a><a hidden data-word-study href="/words/study">今すぐ学ぶ</a></div>
  </details>
}

type Confirmation = {
  data: Record<string, string | string[]>; drafts: WordDraft[]; known: Set<string>
  cost: number; enabled: boolean; back: string
}
export function WordConfirmation({ data, drafts, known, cost, enabled, back }: Confirmation) {
  const count = drafts.filter(d => !known.has(concept(d))).length
  return <form method="post" action="/words/registrations" data-word-confirm>
    {Object.entries(data).map(([name, field]) => [field].flat().map(value =>
      <input type="hidden" name={name} value={value} />))}
    <input type="hidden" name="requestId" value={crypto.randomUUID()} />
    <input type="hidden" name="estimate" value={cost} />
    <h3>新規 {count}語　登録済み {drafts.length - count}語</h3>
    <ul>{drafts.map(word => <li><b>{word.term}</b>{word.sense && '（' + word.sense + '）'}
      {known.has(concept(word)) ? '　出典のみ追加' : '　重要度 ' + importanceNames[word.importance]}</li>)}</ul>
    {count > 0 && (enabled ? <>
      <p>AI解説の費用目安　<b>{usd(cost)}</b>（入力と出力上限から試算）</p>
      <p>新しい用語・文脈と、教材に収録された解説をAIに送ります。冊子の読み取り全文や自分の回答は送信しません。</p>
    </> : <p>AIは未設定です。解説を手入力してから学習できます。</p>)}
    <div class="inline-actions"><button type="submit">{drafts.length}語を単語帳に追加</button>
      <a href={back + '#add-words'} data-word-back>選び直す</a></div>
  </form>
}
