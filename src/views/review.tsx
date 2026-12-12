import { getItemById, subjects, type ExamForm, type Item, type Subject } from '../corpus/catalog'
import { filters, intervals, matches, type ReviewItem, type ReviewFilter } from '../study/review'
import { BookletPreview } from './booklet'
import { Layout } from './layout'
import { ChoiceFields, itemUrl, QuestionBody } from './study'

const practice = (attempt: ReviewItem, filter: ReviewFilter) => `/review/${attempt.item_id}/practice?filter=${filter}`
const list = (subject: Subject, filter: ReviewFilter) => `/review?subject=${subjects[subject].slug}&filter=${filter}`

function scheduled(attempt: ReviewItem) {
  if (!attempt.revision) return '未復習'
  return attempt.next_day ? `次回 ${attempt.next_day}` : '復習完了'
}

export function ReviewPage({ subject, attempts, filter, today }: {
  subject: Subject; attempts: ReviewItem[]; filter: ReviewFilter; today: string
}) {
  const { label, slug } = subjects[subject]
  const rows = attempts.filter(item => matches(item, filter, today))
  const first = rows.find(item => matches(item, 'due', today))
  return <Layout title={`${label}の復習`} active="progress" subject={subject}>
    <header class="page-heading">
      <div><p class="eyebrow">{subject} <span>/</span> {label}</p><h1>復習</h1></div>
      <a class="button secondary" href={`/progress?subject=${slug}`}>学習記録へ</a>
    </header>
    <nav class="inline-actions subject-nav" aria-label="科目">
      {Object.entries(subjects).map(([key, entry]) =>
        <a class={key === subject ? 'button' : 'button secondary'} href={list(key as Subject, filter)}
          aria-current={key === subject ? 'page' : undefined}>{key} {entry.label}</a>)}
    </nav>
    <section class="panel list-panel">
      <nav class="inline-actions" aria-label="復習の対象">
        {(Object.keys(filters) as ReviewFilter[]).map(key =>
          <a class={key === filter ? 'button' : 'button secondary'} href={list(subject, key)} aria-current={key === filter ? 'page' : undefined}>
            {filters[key]} {attempts.filter(item => matches(item, key, today)).length}問
          </a>)}
      </nav>
      <p class="list-note">全期間の要復習と、通常演習の最新の回答で間違えた問題・自信なしの問題が対象です。今日の復習には未復習と期日が来た問題が入ります。</p>
      <details class="list-note">
        <summary>復習の間隔と完了条件</summary>
        <p>期日以降に正解すると、次の復習は順に{intervals.join('日後、')}日後です。その次も正解で完了です。間違えると翌日に最初からやり直します。期日前の正解では日程は変わりません。日付は日本時間です。</p>
        <p>再挑戦しても通常演習の成績と要復習マークは変わりません。</p>
      </details>
      <div class="section-name spaced">
        <h2>{filters[filter]} ・ {rows.length}問</h2>
        {first && <a class="button" href={practice(first, filter)}>復習を開始</a>}
      </div>
      {rows.length === 0 ? <p class="list-note">{filter === 'marked'
        ? '回答後に「要復習にする」を選ぶと、ここに問題が表示されます。' : '該当する問題はありません。'}</p> :
        <ul class="catalog-list">{rows.map(attempt => {
          const entry = getItemById(attempt.item_id)
          if (!entry) return null
          const { form, item } = entry
          const name = `${form.year}年 ${form.period} ・ 問${item.number}`
          return <li class="catalog-row" key={item.group}>
            <div>
              <h3><a href={`${itemUrl(attempt.session_id, item.number)}#result`}>{name}</a></h3>
              <p>{item.format === 'text' ? item.title : '公式冊子で演習'} ・ {scheduled(attempt)}</p>
            </div>
            <div class="inline-actions">
              <a class="button secondary" href={practice(attempt, filter)} aria-label={`${name}に再挑戦`}>再挑戦</a>
              {filter === 'marked' && <form method="post" action={`/review/${item.id}/unmark`}>
                <button class="secondary" aria-label={`${name}の要復習を解除`}>解除</button>
              </form>}
            </div>
          </li>
        })}</ul>}
    </section>
  </Layout>
}

export function RetryPage({ form, item, current, result, next, filter }: {
  form: ExamForm; item: Item; current: ReviewItem; result: boolean; next?: ReviewItem; filter: ReviewFilter
}) {
  const correct = current.review_choice === item.correct
  return <Layout title={`復習 問${item.number}`} active="progress" subject={form.subject}>
    <header class="page-heading">
      <div><p class="eyebrow">復習 ・ {form.subject} ・ {form.year}年 {form.period}</p><h1>問{item.number}</h1></div>
      <a class="button secondary" href={list(form.subject, filter)}>復習一覧へ</a>
    </header>
    <div class={item.format === 'booklet' ? 'study-layout booklet-layout' : ''}>
      {item.format === 'booklet' && <BookletPreview localPdf={`/booklets/${form.id}/${form.version}`} source={form.questions.url} page={item.page} />}
      <article class="panel question">
        <div class="question-inner">
          {item.format === 'text' ? <QuestionBody exam={form} item={item} /> :
            <p>問題冊子で問{item.number}を読み、ア〜エを選んでください。</p>}
          {!result ? <form method="post" action={practice(current, filter)}>
            <input type="hidden" name="session" value={current.session_id} />
            <input type="hidden" name="revision" value={current.revision} />
            <ChoiceFields item={item} />
            <button type="submit">採点する</button>
          </form> : <section id="result" class={`result spaced ${correct ? 'correct' : 'wrong'}`}>
            <div class="result-summary">
              <h2>{correct ? '正解' : '不正解'}</h2>
              <span>公式正答 <b>{item.correct}</b> ・ あなたの回答 <b>{current.review_choice}</b></span>
            </div>
            {item.format === 'text' ? <p>{item.explanation}</p> :
              <a href={form.answers.url} target="_blank" rel="noopener noreferrer">公式解答 PDF</a>}
            <p><strong>{scheduled(current)}</strong></p>
            <div class="inline-actions">
              <a href={`${itemUrl(current.session_id, item.number)}#result`}>元の回答を見る</a>
              {next ? <a class="button" href={practice(next, filter)}>次の復習へ</a> : <a class="button" href={list(form.subject, filter)}>一覧に戻る</a>}
            </div>
          </section>}
        </div>
        <footer class="source">出典　<a href={`${form.questions.url}#page=${item.page}`} target="_blank" rel="noopener noreferrer">{form.officialTitle} 問{item.number}（IPA）</a></footer>
      </article>
    </div>
  </Layout>
}
