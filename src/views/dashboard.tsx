import { afternoonPapers } from '../corpus/afternoon'
import { subjects, type Subject } from '../corpus/catalog'
import type { dashboardData } from '../study/dashboard'
import type { LearningStats } from '../study/learning-stats'
import { ExamDate, MorningStats } from './learning-stats'
import type { WordSummary } from '../vocabulary/store'
import { WordBanner } from './words'
import { Layout } from './layout'

export function Dashboard({ data, stats, dateKey, vocabulary }: {
  data: Awaited<ReturnType<typeof dashboardData>>; stats: LearningStats; dateKey: string; vocabulary: WordSummary
}) {
  const { totals, drafts, understood, revisit, resume } = data
  const cases = afternoonPapers.reduce((sum, paper) => sum + paper.cases.length, 0)
  const count = totals['A-1'].answered + totals['A-2'].answered
  const correct = totals['A-1'].correct + totals['A-2'].correct
  return <Layout title="学習ダッシュボード" active="home" stylesheets={['/words.css']}>
    <header class="page-heading dashboard-heading">
      <h1>学習ダッシュボード</h1>
      <ExamDate dateKey={dateKey} />
    </header>
    <section class="dashboard-resume">
      <div><h2>{resume ? '前回の続き' : '演習を始める'}</h2>
        <p>{resume ? resume.label : '午前の選択問題と午後の記述問題を、年度・期から選べます。'}</p></div>
      <div class="inline-actions">{resume ? <a class="button" href={resume.url}>演習を再開</a> : <>
        <a class="button" href="/catalog">午前問題を選ぶ</a>
        <a class="button secondary" href="/afternoon">午後問題を選ぶ</a>
      </>}<a class="button secondary" href="/contents">コンテンツで学ぶ</a></div>
    </section>
    <WordBanner home summary={vocabulary} />
    <section class="dashboard-section" aria-labelledby="statistics"><h2 id="statistics">これまでの学習</h2>
      <div class="stat-grid">
        <div class="panel stat"><span>午前の延べ回答数</span><strong>{count}<small> 問</small></strong></div>
        <div class="panel stat"><span>午前の正答率</span><strong>{count ? `${Math.round(correct * 100 / count)}%` : '—'}</strong></div>
        <div class="panel stat"><span>午後の自己評価済み</span><strong>{understood + revisit}<small> / {cases} 問</small></strong></div>
      </div>
    </section>
    <MorningStats stats={stats} />
    <section class="dashboard-section panel list-panel" aria-labelledby="courses"><h2 id="courses">科目別の学習状況</h2>
      <ul class="catalog-list">
        {(Object.keys(subjects) as Subject[]).map(subject => {
          const { label, slug } = subjects[subject]
          const total = totals[subject]
          return <li class="catalog-row" key={slug}><div><h3>{label}（{subject}）</h3>
            <p>{total.answered ? `延べ${total.answered}問に回答 ・ ${total.correct}問正解` : '未回答'}</p></div>
            <div class="inline-actions"><a href={`/progress?subject=${slug}`}>学習記録</a>
              <a href={`/review?subject=${slug}&filter=due`}>今日の復習</a>
              <a class="button secondary" href={`/catalog?subject=${slug}`}>問題を選ぶ</a></div></li>
        })}
        <li class="catalog-row"><div><h3>午後（科目B）</h3><p>下書き {drafts}問 ・ 理解できた {understood}問 ・ 要復習 {revisit}問</p></div>
          <a class="button secondary" href="/afternoon">記述問題を選ぶ</a></li>
      </ul>
    </section>
  </Layout>
}
