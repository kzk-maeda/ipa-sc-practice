import { subjects, type Subject } from '../corpus/catalog'
import type { LearningStats } from '../study/learning-stats'

export function ExamDate({ dateKey }: { dateKey: string }) {
  return <>
    <details class="exam-date" data-exam-date={dateKey} hidden>
      <summary>試験日を設定</summary>
      <form class="inline-actions">
        <label>試験日 <input type="date" required /></label>
        <button type="submit">保存</button>
        <button class="secondary" type="button" hidden>解除</button>
      </form>
      <p role="status">このブラウザに保存します。日数は日本時間で計算します。</p>
    </details>
    <script src="/exam-date.js" defer></script>
  </>
}

function shortDate(date: string) {
  return `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`
}

function Calendar({ days }: Pick<LearningStats, 'days'>) {
  const offset = new Date(days[0].date).getUTCDay()
  const active = days.filter(entry => entry.answered).length
  return <section class="panel list-panel" aria-labelledby="daily-answers">
    <div class="section-name"><h2 id="daily-answers">午前の日別回答数</h2><span class="pill">学習 {active} / {days.length} 日</span></div>
    <p class="muted">{shortDate(days[0].date)}〜{shortDate(days.at(-1)!.date)}（日本時間）</p>
    <div class="activity-calendar">
      {Array.from('日月火水木金土', name => <span key={name} aria-hidden="true">{name}</span>)}
      {Array.from({ length: offset }, (_, i) => <span key={i} aria-hidden="true" />)}
      {days.map(({ date, answered, correct }) => {
        const level = answered >= 20 ? 4 : answered >= 10 ? 3 : answered >= 5 ? 2 : answered ? 1 : 0
        const label = `${shortDate(date)}、${answered}問中${correct}問正解`
        return <time key={date} datetime={date} data-level={level} aria-label={label} title={label}>
          <small>{shortDate(date)}</small><strong>{answered || '–'}</strong>
        </time>
      })}
    </div>
  </section>
}

function Accuracy({ stats }: { stats: LearningStats }) {
  const rows = [['直近7日', stats.week], ['直近30日', stats.month],
    ['初見（全期間）', stats.first], ['再挑戦（全期間）', stats.repeats]] as const
  return <section class="panel list-panel" aria-labelledby="accuracy">
    <h2 id="accuracy">午前の正答率の内訳</h2>
    <table class="accuracy-table">
      <thead><tr><th scope="col">対象</th><th scope="col">正解 / 回答</th><th scope="col">正答率</th></tr></thead>
      <tbody>{rows.map(([label, { answered, correct }]) => <tr key={label}>
        <th scope="row">{label}</th><td>{correct} / {answered}</td>
        <td><strong>{answered ? `${Math.round(correct * 100 / answered)}%` : '—'}</strong></td>
      </tr>)}</tbody>
    </table>
    <p class="muted">通常演習で、各問題の最初の回答を初見、2回目以降の回答を再挑戦として集計します。</p>
    <ul class="remaining-questions">
      {(Object.keys(subjects) as Subject[]).map(key => <li key={key}>
        <span>{subjects[key].label} ・ 未着手 <strong>{stats.remaining[key]}</strong>問</span>
        <a href={`/progress?subject=${subjects[key].slug}#categories`}>{subjects[key].label}の弱点を分野別に見る</a>
      </li>)}
    </ul>
  </section>
}

export function MorningStats({ stats }: { stats: LearningStats }) {
  return <div class="dashboard-section morning-stats">
    <Calendar days={stats.days} />
    <Accuracy stats={stats} />
  </div>
}
