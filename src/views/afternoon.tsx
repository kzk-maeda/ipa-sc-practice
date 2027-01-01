import type { Feedback } from '../ai/afternoon'
import { usd } from '../ai/pricing'
import { lessonsForAfternoon } from '../contents/catalog'
import { Answer } from './ai'
import {
  afternoonCount, afternoonPapers, afternoonPdf, afternoonUrl, afternoonYears,
  type AfternoonCase as SourceCase, type AfternoonPaper, type Material,
} from '../corpus/afternoon'
import { assessments, type Assessment, type WorkSummary } from '../study/afternoon'
import type { Answers } from '../study/afternoon-answers'
import { AnswerEditor, WrittenAnswers } from './answer-sheet'
import { Layout } from './layout'
import { BookletPreview } from './booklet'

function catalogUrl(year: string) {
  return '/afternoon?year=' + year
}

const format: Record<string, string> = {
  午後: '150分・4問から2問を選択',
  午後Ⅰ: '90分・3問から2問を選択',
  午後Ⅱ: '120分・2問から1問を選択',
}

export function AfternoonCatalog({ year, work }: { year: string; work: WorkSummary[] }) {
  const progress = new Map(work.map(w => [w.paper_id + '/' + w.case_number, w]))
  return <Layout title="午後の記述問題" active="afternoon" stylesheets={['/afternoon.css']}>
    <header class="page-heading"><div><p class="eyebrow">科目B</p><h1>午後の記述問題</h1>
      <p>全{afternoonCount}問。2023年春期までの午後Ⅰ・午後Ⅱも、大問ごとに解答例と採点講評で復習できます。</p></div></header>
    <nav class="pm-years" aria-label="午後問題の年度">
      {afternoonYears.map(value => {
        const cases = afternoonPapers.filter(p => p.year === value)
          .flatMap(p => p.cases.map(item => progress.get(p.id + '/' + item.number)))
        const done = cases.filter(entry => entry?.assessment).length
        return <a key={value} href={catalogUrl(value)} aria-current={value === year ? 'page' : undefined}>
          {value}年<small>評価済 {done}/{cases.length}</small>
        </a>
      })}
    </nav>
    {afternoonPapers.filter(p => p.year === year).map(paper => <section class="panel list-panel spaced pm-paper" key={paper.id}>
      <div class="section-name"><h2>{paper.label} <span class="pill">{paper.part}</span></h2><a href={paper.indexUrl}>IPA掲載資料</a></div>
      <p class="list-note">{format[paper.part]}</p>
      <ol class="catalog-list">{paper.cases.map(item => {
        const entry = progress.get(paper.id + '/' + item.number)
        return <li class="catalog-row" key={item.number}><div><h3>問{item.number}　{item.title}</h3>
          <p>設問{item.sections}題 ・ {entry?.assessment ? assessments[entry.assessment] : entry ? '下書き' : '未着手'}</p></div>
          <a class="button secondary" href={afternoonUrl(paper, item) + (entry?.assessment ? '?view=answers' : '')}>{entry ? '答案を開く' : '解く'}</a></li>
      })}</ol>
    </section>)}
  </Layout>
}

type AfternoonCase = SourceCase & FeedbackProps
type FeedbackProps = { feedback?: Feedback | { state: 'unavailable' } | null; notice?: string }

function FeedbackSection({ feedback, notice, url, revision }: FeedbackProps & { url: string; revision: number }) {
  if (!feedback) return null
  return <section id="feedback" class="ai-section" aria-labelledby="feedback-heading">
    <div class="ai-heading"><h3 id="feedback-heading">AIの参考添削</h3><span>公式の採点ではありません</span></div>
    {feedback.state === 'unavailable' && <p role="status">添削の状態を確認できませんでした。</p>}
    {feedback.state === 'ready' && <form method="post" action={`${url}/feedback`}>
      <input type="hidden" name="revision" value={revision} />
      <input type="hidden" name="requestId" value={feedback.request.id} />
      <p>この大問の保存済み答案とIPA資料の要約をAIに送り、小問別に字数・要点・改善例を確認します。個人情報や機密情報は含めないでください。</p>
      <p class="ai-costs">今回の見積もり {usd(feedback.request.reserve)}（最大出力を想定）。同じ答案では30日間、結果を再利用します。</p>
      {(notice || feedback.retry) && <p role="status">{notice || '添削が完了しませんでした。再度依頼できます。'}</p>}
      <button type="submit">{feedback.retry ? '添削を再依頼する' : 'AIに添削を依頼する'}</button>
    </form>}
    {feedback.state === 'pending' && <p role="status">添削中です。<a href={`${url}?view=answers#feedback`}>結果を確認</a></p>}
    {feedback.state === 'complete' && <>
      <p class="muted">解答例・採点講評と照らして確認してください。推論費用の概算 {usd(feedback.cost)}</p>
      <Answer text={feedback.answer} />
    </>}
  </section>
}

const titles: Record<Material, string> = { questions: '公式問題冊子', answers: '公式解答例', commentary: '採点講評' }

export function AfternoonExercise({ paper, item, answers, revision, assessment, material, saved, draftKey }: {
  paper: AfternoonPaper; item: AfternoonCase; answers: Answers; revision: number; assessment: Assessment | null
  material: Material; saved: boolean; draftKey: string
}) {
  const url = afternoonUrl(paper, item)
  const reviewing = material !== 'questions'
  const topics = reviewing ? lessonsForAfternoon(paper.id, item.number) : []
  const page = material === 'questions' ? item.page : material === 'answers' ? item.answerPage : item.commentaryPage
  const title = `問${item.number}　${item.title}`
  return <Layout title={`${paper.label} ${paper.part} ${title}`} active="afternoon" stylesheets={['/afternoon.css']}>
    <header class="page-heading"><div><p class="eyebrow">{paper.label} <span>/</span> {paper.part}</p><h1>{title}</h1></div>
      <a class="button secondary" href={catalogUrl(paper.year)}>問題一覧</a></header>
    <nav class="pm-jump" aria-label="冊子と答案の移動">
      <a href="#question-booklet">{reviewing ? titles[material] : '問題冊子'}</a>
      <a href="#answer-panel">解答欄</a>
    </nav>
    <div class="study-layout booklet-layout pm-layout">
      <BookletPreview localPdf={afternoonPdf(paper, material)} source={paper[material].url} page={page} title={titles[material]} />
      <section id="answer-panel" class="panel question" aria-labelledby="answer-heading">
        <header class="question-header"><h2 id="answer-heading">{reviewing ? '答案を振り返る' : '記述答案'}</h2>
          <span data-draft-badge class="pill">{revision > 0 && (assessment ? assessments[assessment] : '下書き')}</span>
        </header>
        <div class="question-inner">
          {item.guidance && <p class="pm-notice">{item.guidance}</p>}
          {saved && <p role="status" class="save-notice">保存しました。</p>}
          {reviewing ? <>
            <div class="inline-actions"><a href={`${url}?view=answers`} aria-current={material === 'answers' ? 'page' : undefined}>公式解答例</a>
              <a href={`${url}?view=commentary`} aria-current={material === 'commentary' ? 'page' : undefined}>採点講評</a>
              <a href={url}>答案を編集</a>
              {item.feedback && <a href="#feedback">AI添削へ</a>}</div>
            <WrittenAnswers paperId={paper.id} number={item.number} answers={answers} />
            <FeedbackSection feedback={item.feedback} notice={item.notice} url={url} revision={revision} />
            <form method="post" action={`${url}/assessment`}><input type="hidden" name="revision" value={revision} />
              <fieldset class="choices"><legend>この大問の自己評価</legend><div class="inline-actions">
                <button name="assessment" value="understood">理解できた</button>
                <button class="secondary" name="assessment" value="revisit">要復習</button></div></fieldset>
            </form>
            {topics.length > 0 && <nav aria-label="関連するコンテンツ" class="list-note">
              <h3>関連するコンテンツ</h3>
              {topics.map(topic => <p><a href={topic.href}>{topic.label}</a></p>)}
            </nav>}
          </> : <form data-draft method="post" action={url} enctype="multipart/form-data">
            <input type="hidden" name="revision" value={revision} />
            <input type="hidden" name="draftKey" value={draftKey} />
            <AnswerEditor paperId={paper.id} number={item.number} answers={answers} source={paper.questions.url} />
            <p role="status" data-draft-status class="muted"></p>
            <div data-draft-conflict hidden>
              <a href={url} target="_blank" rel="noopener noreferrer">保存済みの答案を別タブで開く</a>
              <button type="button" class="secondary">未保存の変更を破棄して再読込</button>
            </div>
            <div class="pm-save"><button class="secondary" name="intent" value="draft">下書きを保存</button>
              <button name="intent" value="compare">保存して解答例と照合</button></div>
          </form>}
        </div>
      </section>
    </div>
    <script src="/afternoon.js" defer></script>
  </Layout>
}

export function DraftConflict({ paper, item, answers }: { paper: AfternoonPaper; item: AfternoonCase; answers: Answers }) {
  return <Layout title="答案の更新を確認" active="afternoon" stylesheets={['/afternoon.css']}>
    <section class="panel list-panel"><h1>別の画面で答案が更新されました</h1>
      <p>今回の入力を下に表示しています。必要な箇所をコピーして、保存済みの答案に反映してください。</p>
      <WrittenAnswers paperId={paper.id} number={item.number} answers={answers} />
      <a class="button" href={afternoonUrl(paper, item)}>保存済みの答案を開く</a>
    </section>
  </Layout>
}
