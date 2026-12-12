import { getItemById, subjects, type Subject } from '../corpus/catalog'
import type { Attempt } from '../study/store'
import { Layout } from './layout'
import { itemUrl } from './study'

export function ReviewPage({ subject, attempts }: { subject: Subject; attempts: Attempt[] }) {
  const { label, slug } = subjects[subject]
  return <Layout title={`${label}の要復習`} active="progress" subject={subject}>
    <header class="page-heading">
      <div><p class="eyebrow">{subject} <span>/</span> {label}</p><h1>要復習にした問題</h1></div>
      <a class="button secondary" href={`/progress?subject=${slug}`}>学習記録へ</a>
    </header>
    <nav class="inline-actions subject-nav" aria-label="科目">
      {Object.entries(subjects).map(([key, entry]) =>
        <a class={key === subject ? 'button' : 'button secondary'} href={`/review?subject=${entry.slug}`}
          aria-current={key === subject ? 'page' : undefined}>{key} {entry.label}</a>)}
    </nav>
    <section class="panel list-panel">
      <div class="section-name"><h2>全期間 ・ {attempts.length}問</h2></div>
      {attempts.length === 0 ? <p class="list-note">回答後に「要復習にする」を選ぶと、ここに問題が表示されます。</p> :
        <ul class="history">{attempts.map(attempt => {
          const entry = getItemById(attempt.item_id)
          if (!entry) return null
          const { form, item } = entry
          const name = `${form.year}年 ${form.period} ・ 問${item.number}`
          return <li key={item.group}>
            <div>
              <a href={`${itemUrl(attempt.session_id, item.number)}#result`}>{name}</a>
              <span class="muted">{item.format === 'text' ? item.title : '公式冊子で演習'} ・ 前回{attempt.correct ? '正解' : '不正解'}</span>
            </div>
            <form method="post" action={`/review/${item.id}/unmark`}>
              <button class="secondary" aria-label={`${name}の要復習を解除`}>解除</button>
            </form>
          </li>
        })}</ul>}
    </section>
  </Layout>
}
