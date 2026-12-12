import { choices, getItem, subjects, type ExamForm, type Item } from '../corpus/catalog'
import { deadline, type examHistory, type examState } from '../study/mock-exam'
import { BookletPreview } from './booklet'
import { Layout } from './layout'
import { QuestionBody } from './study'

type State = ReturnType<typeof examState>

const jst = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', dateStyle: 'short', timeStyle: 'medium' })
function clock(ms: number) {
  const seconds = Math.ceil(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function ExamIntro({ exam, history }: { exam: ExamForm; history: Awaited<ReturnType<typeof examHistory>> }) {
  const now = Date.now()
  return <Layout title="模擬試験" active="catalog" subject={exam.subject}>
    <header class="page-heading"><div><p class="eyebrow">{exam.officialTitle}</p><h1>模擬試験</h1></div></header>
    <section class="panel list-panel">
      <h2>{exam.questionCount}問 ・ 制限時間 {exam.durationMinutes}分</h2>
      <p>回答を変えたり、見直したい問題に印を付けたりできます。提出時または時間切れに一括で採点します。未回答は不正解として扱います。</p>
      <p>画面を閉じても時間は進みます。時間切れになると保存済みの回答で採点します。結果は通常の演習記録とは別に、この画面に残ります。</p>
      <form method="post" action="/mock-exams" class="inline-actions spaced">
        <input type="hidden" name="form" value={exam.id} />
        <input type="hidden" name="id" value={crypto.randomUUID()} />
        <button>模擬試験を開始</button>
        <a href={`/catalog?subject=${subjects[exam.subject].slug}&year=${exam.year}`}>年度・期に戻る</a>
      </form>
    </section>
    {history.length > 0 && <section class="panel list-panel spaced">
      <h2>受験履歴</h2>
      <ul class="history">{history.map(row => {
        const open = row.submitted_at === null && now < deadline(exam, row.started_at)
        return <li key={row.id}><span>{jst.format(row.started_at)} 開始（日本時間）</span>
          <a class="button secondary" href={`/mock-exams/${row.id}`}>{open ? '模擬試験を再開' : '結果を見る'}</a></li>
      })}</ul>
    </section>}
  </Layout>
}

function Sheet({ exam, state, url }: { exam: ExamForm; state: State; url: string }) {
  const { sheet, finished } = state
  const count = sheet.answers.filter(answer => answer.choice).length
  const correct = exam.items.filter((item, i) => sheet.answers[i].choice === item.correct).length
  return <section class="panel list-panel">
    <h2>{finished ? `正解 ${correct} / ${exam.questionCount}問（${Math.round(correct * 100 / exam.questionCount)}%）` : '提出前の確認'}</h2>
      <p>未回答 {exam.questionCount - count}問 ・ 見直し {sheet.answers.filter(a => a.flagged).length}問
      {finished && ` ・ 経過時間 ${clock(state.elapsed)}`}</p>
      <p class="muted">各問の回答時間は分・秒で表示します。見直しの時間も含みます。</p>
    {!finished && <button class="spaced" name="target" value="submit">提出して採点する</button>}
    <ol class="history">{exam.items.map((item, i) => {
      const answer = sheet.answers[i]
      const right = answer.choice === item.correct
      return <li key={item.number}>
        <div>問{item.number}　{answer.choice || '未回答'}　{clock(answer.elapsed)}
          {answer.flagged && <span class="pill">見直し</span>}
          {finished && <span class={`pill ${right ? 'correct' : 'wrong'}`}>{right ? '正解' : `不正解 ・ 正答 ${item.correct}`}</span>}</div>
        {finished
          ? <a href={`${url}?review=${item.number}`}>問{item.number}を振り返る</a>
          : <button class="secondary" name="target" value={item.number}>問{item.number}に戻る</button>}
      </li>
    })}</ol>
  </section>
}

function Question({ exam, item, state, url }: { exam: ExamForm; item: Item; state: State; url: string }) {
  const { sheet, finished } = state
  const answer = sheet.answers[item.number - 1]
  const booklet = item.format === 'booklet'
  return <div class={booklet ? 'study-layout booklet-layout' : undefined}>
    {booklet && <BookletPreview localPdf={`/booklets/${exam.id}/${exam.version}`} source={exam.questions.url} page={item.page} />}
    <article class="panel question">
      <header class="question-header"><h2>問{item.number}<small> / {exam.questionCount}</small></h2></header>
      <div class="question-inner">
        {item.format === 'text' && <QuestionBody exam={exam} item={item} />}
        <fieldset class="choices" disabled={finished}>
          <legend>選択肢</legend>
          {choices.map((choice, i) => <label class="choice" key={choice}>
            <input type="radio" name="choice" value={choice} checked={answer.choice === choice} />
            <span class="choice-key">{choice}</span>{item.format === 'text' && <span>{item.options[i]}</span>}
          </label>)}
          {!finished && <label class="choice"><input type="radio" name="choice" value="" checked={!answer.choice} />未回答</label>}
        </fieldset>
        {finished ? <>
          <div class="result"><h3>正答 {item.correct} ・ あなたの回答 {answer.choice || '未回答'}</h3>
            {item.format === 'text' ? <p>{item.explanation}</p> : <a href={exam.answers.url}>公式解答 PDF</a>}</div>
          <a class="button spaced" href={url}>結果一覧へ</a>
        </> : <>
          <div class="answer-actions"><label><input type="checkbox" name="flagged" value="1" checked={answer.flagged} /> あとで見直す</label>
            <span class="muted" role="status" data-save-status></span></div>
          <div class="inline-actions spaced">
            {item.number > 1 && <button class="secondary" name="target" value={item.number - 1}>前の問題</button>}
            {item.number < exam.questionCount && <button name="target" value={item.number + 1}>次の問題</button>}
            <button class={item.number < exam.questionCount ? 'secondary' : ''} name="target" value="0">回答一覧・提出へ</button>
          </div>
          <noscript><p>問題の移動時と「回答一覧・提出へ」を押したときに保存します。</p></noscript>
        </>}
      </div>
    </article>
  </div>
}

export function ExamPage({ exam, id, revision, state, review, conflict }: {
  exam: ExamForm; id: string; revision: number; state: State; review: number; conflict: boolean
}) {
  const { sheet, finished, ends } = state
  const item = getItem(exam, finished ? review : sheet.position)
  const url = `/mock-exams/${id}`
  const title = finished ? '模擬試験の結果' : '模擬試験'
  const content = item ? <Question {...{ exam, item, state, url }} /> : <Sheet {...{ exam, state, url }} />
  return <Layout title={title} active="catalog" subject={exam.subject}>
    <header class="page-heading"><div><p class="eyebrow">{exam.officialTitle}</p><h1>{title}</h1></div>
      {finished && <a class="button secondary" href={`/mock-exams?form=${exam.id}`}>受験履歴へ</a>}</header>
    {finished ? <>
      {sheet.since === ends && <p role="status">時間切れのため、保存済みの回答で採点しました。</p>}
      {content}
    </> : <>
      <div class="mock-clock">残り <strong role="timer" data-remaining={ends - sheet.since}>{clock(ends - sheet.since)}</strong>
        <small>終了 {jst.format(ends)}（日本時間）</small></div>
      {conflict && <p role="alert">別の画面で更新されたため、最新の保存内容を表示しています。回答を確認してください。</p>}
      <form method="post" action={url} data-mock-exam>
        <input type="hidden" name="revision" value={revision} />
        {content}
      </form>
      <script defer src="/mock-exam.js"></script>
    </>}
  </Layout>
}
