import { afternoonPapers, afternoonPdf, afternoonUrl, type AfternoonCase, type AfternoonPaper, type Material } from '../corpus/afternoon'
import { assessments, type Assessment, type WorkSummary } from '../study/afternoon'
import { Layout } from './layout'
import { BookletPreview } from './booklet'

export function AfternoonCatalog({ work }: { work: WorkSummary[] }) {
  return <Layout title="午後の記述問題" active="afternoon">
    <header class="page-heading"><div><p class="eyebrow">科目B</p><h1>午後の記述問題</h1>
      <p>本試験は150分で4問から2問を選択します。ここでは大問ごとに答案を保存し、解答例と採点講評で復習できます。</p></div></header>
    {afternoonPapers.map(paper => <section class="panel list-panel spaced" key={paper.id}>
      <div class="section-name"><h2>{paper.label}</h2><a href={paper.indexUrl}>IPA掲載資料</a></div>
      <ol class="catalog-list">{paper.cases.map(item => {
        const entry = work.find(w => w.paper_id === paper.id && w.case_number === item.number)
        return <li class="catalog-row" key={item.number}><div><h3>問{item.number}　{item.title}</h3>
          <p>設問{item.sections}題 ・ {entry?.assessment ? assessments[entry.assessment] : entry ? '下書き' : '未着手'}</p></div>
          <a class="button secondary" href={afternoonUrl(paper, item) + (entry?.assessment ? '?view=answers' : '')}>{entry ? '答案を開く' : '解く'}</a></li>
      })}</ol>
    </section>)}
  </Layout>
}

function WrittenAnswers({ answers }: { answers: string[] }) {
  return <dl class="written-answers">{answers.map((value, i) => <div key={i}><dt>設問{i + 1}</dt><dd>{value || '未回答'}</dd></div>)}</dl>
}

export const sectionLimit = 350
const titles: Record<Material, string> = { questions: '公式問題冊子', answers: '公式解答例', commentary: '採点講評' }

export function AfternoonExercise({ paper, item, answers, revision, assessment, material, saved, draftKey }: {
  paper: AfternoonPaper; item: AfternoonCase; answers: string[]; revision: number; assessment: Assessment | null
  material: Material; saved: boolean; draftKey: string
}) {
  const url = afternoonUrl(paper, item)
  const reviewing = material !== 'questions'
  const page = material === 'questions' ? item.page : material === 'answers' ? item.answerPage : item.commentaryPage
  const title = `問${item.number}　${item.title}`
  return <Layout title={`${paper.label} 午後 ${title}`} active="afternoon">
    <header class="page-heading"><div><p class="eyebrow">{paper.label} <span>/</span> 午後</p><h1>{title}</h1></div>
      <a class="button secondary" href="/afternoon">問題一覧</a></header>
    <div class="study-layout booklet-layout">
      <BookletPreview localPdf={afternoonPdf(paper, material)} source={paper[material].url} page={page} title={titles[material]} />
      <section class="panel question" aria-labelledby="answer-heading">
        <header class="question-header"><h2 id="answer-heading">{reviewing ? '答案を振り返る' : '記述答案'}</h2>
          <span data-draft-badge class="pill">{revision > 0 && (assessment ? assessments[assessment] : '下書き')}</span>
        </header>
        <div class="question-inner">
          {saved && <p role="status" class="save-notice">保存しました。</p>}
          {reviewing ? <>
            <div class="inline-actions"><a href={`${url}?view=answers`} aria-current={material === 'answers' ? 'page' : undefined}>公式解答例</a>
              <a href={`${url}?view=commentary`} aria-current={material === 'commentary' ? 'page' : undefined}>採点講評</a></div>
            <WrittenAnswers answers={answers} />
            <form method="post" action={`${url}/assessment`}><input type="hidden" name="revision" value={revision} />
              <fieldset class="choices"><legend>この大問の自己評価</legend><div class="inline-actions">
                <button name="assessment" value="understood">理解できた</button>
                <button class="secondary" name="assessment" value="revisit">要復習</button></div></fieldset>
            </form><a href={url}>答案を編集</a>
          </> : <form data-draft method="post" action={url} enctype="multipart/form-data">
            <input type="hidden" name="revision" value={revision} />
            <input type="hidden" name="draftKey" value={draftKey} />
            <p class="muted">小問番号を添えて、設問ごとに記入してください。各欄{sectionLimit}字まで保存できます。</p>
            <div class="written-answers">{answers.map((value, i) => <label key={i}>設問{i + 1}
              <textarea name={`answer${i + 1}`} maxlength={sectionLimit} rows={3}>{value}</textarea></label>)}</div>
            <p role="status" data-draft-status class="muted"></p>
            <div data-draft-conflict hidden>
              <a href={url} target="_blank" rel="noopener noreferrer">保存済みの答案を別タブで開く</a>
              <button type="button" class="secondary">未保存の変更を破棄して再読込</button>
            </div>
            <div class="inline-actions"><button class="secondary" name="intent" value="draft">下書きを保存</button>
              <button name="intent" value="compare">保存して解答例と照合</button></div>
            <script src="/afternoon.js" defer></script>
          </form>}
        </div>
      </section>
    </div>
  </Layout>
}

export function DraftConflict({ paper, item, answers }: { paper: AfternoonPaper; item: AfternoonCase; answers: string[] }) {
  return <Layout title="答案の更新を確認" active="afternoon">
    <section class="panel list-panel"><h1>別の画面で答案が更新されました</h1>
      <p>今回の入力を下に表示しています。必要な箇所をコピーして、保存済みの答案に反映してください。</p>
      <WrittenAnswers answers={answers} />
      <a class="button" href={afternoonUrl(paper, item)}>保存済みの答案を開く</a>
    </section>
  </Layout>
}
