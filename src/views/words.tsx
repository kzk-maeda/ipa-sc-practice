import type { Child } from 'hono/jsx'
import { usd } from '../ai/pricing'
import { categories, getItemById, subjects, type Category } from '../corpus/catalog'
import { type Filter, type History, type WordGenre, pageSize, statuses } from '../vocabulary/library'
import { type Grade, intervalLabel, ratingNames } from '../vocabulary/schedule'
import { importanceNames, type Source, type Word, type WordSummary } from '../vocabulary/store'
import { Layout } from './layout'

const dateFormat = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
export const dateLabel = (time: number) => dateFormat.format(time)
const field = (key: string) => categories[key as Category]?.label ?? '未分類'
const url = (card: Pick<Word, 'id'>) => '/words/' + card.id

export function WordBanner({ summary, home }: { summary: WordSummary; home?: boolean }) {
  const { total, fresh, due, upcoming, drafts } = summary
  return <section class="word-banner panel">
    <div><h2>単語学習</h2>
      {total ? <>
        <p>今の復習 <b>{due}語</b>　新規 <b>{fresh}語</b>　登録 {total}語</p>
        {upcoming !== null && <small>次の復習　{dateLabel(upcoming)}（日本時間）</small>}
        {!!drafts && <p><a href="/words?state=draft">解説待ち {drafts}語を確認</a></p>}
      </> : <p>午前演習の採点後に用語を選ぶか、ここから手入力できます。</p>}
    </div>
    {due + fresh > 0 ? <a class="button" href="/words/study">学習を始める</a> : total && home ?
      <a class="button secondary" href="/words">単語帳を開く</a> :
      <a class="button" href="/words/new">単語を登録する</a>}
  </section>
}

function Shell({ active, children }: { active: string; children: Child }) {
  const pages = [['/words', '単語一覧'], ['/words/genres', 'ジャンル別'], ['/words/study', '単語学習'], ['/words/history', '学習履歴'], ['/words/new', '手入力']]
  return <Layout title="単語帳" active="words" stylesheets={['/words.css']}>
    <div class="word-shell">
      <header><h1>単語帳</h1><nav aria-label="単語帳">{pages.map(([href, title]) =>
        <a href={href} aria-current={href === active ? 'page' : undefined}>{title}</a>)}</nav></header>
      {children}
    </div>
  </Layout>
}

function Pager({ path, page, more }: { path: string; page: number; more: boolean }) {
  const link = (n: number) => path + (path.includes('?') ? '&' : '?') + 'page=' + n
  return <div class="inline-actions">
    {page > 0 && <a href={link(page - 1)}>前へ</a>}
    {more && <a href={link(page + 1)}>次へ</a>}
  </div>
}

function Fields({ selected, all }: { selected?: string; all?: boolean }) {
  return <select name="category">
    {all && <option value="">すべての分野</option>}
    <option value="unclassified" selected={selected === 'unclassified'}>未分類</option>
    {Object.entries(categories).map(([key, c]) => <option value={key} selected={selected === key}>{c.label}</option>)}
  </select>
}

function Importance({ selected, all }: { selected?: string; all?: boolean }) {
  return <select name="importance">{all && <option value="">すべて</option>}
    {importanceNames.map((name, i) => <option value={i} selected={selected === String(i)}>{name}</option>)}
  </select>
}

function Status({ word, now }: { word: Word | WordGenre['words'][number]; now: number }) {
  const ready = 'ready' in word ? word.ready : word.definition
  const status = !ready ? (word.generation_until ?? 0) > now ? '生成中' : '要確認' :
    word.paused ? '一時停止' : !word.due_at ? '未学習' : word.due_at <= now ? '復習の時間' : '次回 ' + dateLabel(word.due_at)
  return <span class="word-status">{status}</span>
}

export function WordList({ cards, summary, filter, page, now, notice }: {
  cards: Word[]; summary: WordSummary; filter: Filter; page: number; now: number; notice?: string
}) {
  return <Shell active="/words">
    {notice && <p role="status" class="word-note">{notice}</p>}
    <WordBanner summary={summary} />
    {summary.total > 0 && <>
      <form class="word-filter" action="/words">
        <label>検索<input name="q" type="search" value={filter.q} maxlength={80} placeholder="用語・正式名称" /></label>
        <label>分野<Fields all selected={filter.category} /></label>
        <label>重要度<Importance all selected={filter.importance} /></label>
        <label>状態<select name="state"><option value="">すべて</option>
          {Object.entries(statuses).map(([key, value]) => <option value={key} selected={filter.state === key}>{value}</option>)}
        </select></label>
        <button>絞り込む</button>
      </form>
      {!cards.length && <p>該当する単語はありません。<a href="/words">一覧に戻る</a></p>}
      <ul class="panel word-list">{cards.slice(0, pageSize).map(word => <li><a href={url(word)}>
        <div><strong>{word.term}</strong>{word.sense && <span>（{word.sense}）</span>}
          <small>{field(word.category)}　・　重要度 {importanceNames[word.importance]}</small></div>
        <Status word={word} now={now} />
      </a></li>)}</ul>
      <Pager page={page} more={cards.length > pageSize} path={'/words?' + new URLSearchParams(filter)} />
      <details class="word-help"><summary>単語と評価履歴をダウンロード</summary>
        <div class="inline-actions"><a href="/words/export/json">JSON形式</a><a href="/words/export/csv">CSV形式</a></div>
      </details>
    </>}
    <p class="word-muted">復習間隔は最短12時間で、FSRSで計算します。単語の評価は過去問の成績や復習日に影響しません。</p>
  </Shell>
}

export function WordGenres({ groups, now }: { groups: WordGenre[]; now: number }) {
  const count = groups.reduce((n, group) => n + group.total, 0)
  return <Shell active="/words/genres">
    <div class="word-between">
      <h2>ジャンル別の単語</h2>
      <span class="word-muted">{groups.length}ジャンル　{count}語</span>
    </div>
    {!groups.length && <section class="word-panel panel">
      <p>単語を登録すると、分野ごとにここに並びます。</p>
      <div class="inline-actions"><a class="button" href="/words/new">単語を登録する</a>
        <a href="/study">午前演習から追加する</a></div>
    </section>}
    {groups.map(({ category, total, words }) => <details class="panel word-genre" open>
      <summary><span>{field(category)}</span><b>{total}語</b></summary>
      <ul class="word-list">{words.map(word => <li><a href={url(word)}>
        <div><strong>{word.term}</strong>{word.sense && '（' + word.sense + '）'}
          <small>重要度 {importanceNames[word.importance]}</small></div>
        <Status word={word} now={now} />
      </a></li>)}</ul>
      {total > words.length && <a class="genre-all" href={'/words?category=' + encodeURIComponent(category)}>
        {field(category)}の全{total}語を見る</a>}
    </details>)}
  </Shell>
}

function Editor({ word }: { word?: Word }) {
  return <form enctype="multipart/form-data" class="word-editor" action={word ? url(word) + '/edit' : '/words'} method="post">
    {word ? <input type="hidden" name="revision" value={word.revision} /> : <>
      <input type="hidden" name="requestId" value={crypto.randomUUID()} />
      <label>単語<input name="term" maxlength={80} required placeholder="例　RA" /></label>
      <label>文脈（同じ略語を区別するとき）<input name="sense" maxlength={60} placeholder="例　PKI" /></label>
    </>}
    <label>正式名称・別名<input name="full_name" maxlength={160} value={word?.full_name} /></label>
    <div class="word-pair">
      <label>分野<Fields selected={word?.category} /></label>
      <label>重要度<Importance selected={String(word?.importance ?? 0)} /></label>
    </div>
    <label>解説<textarea required name="definition" maxlength={600} rows={4}>{word?.definition}</textarea></label>
    <label>覚えるポイント<textarea name="tip" maxlength={300} rows={2}>{word?.tip}</textarea></label>
    <button>{word ? '変更を保存' : '単語を登録'}</button>
  </form>
}

export function NewWord() {
  return <Shell active="/words/new"><section class="word-panel panel">
    <h2>単語を手入力</h2><p class="word-muted">表面に出るのは単語と文脈です。正式名称は裏面に表示します。</p>
    <Editor />
  </section></Shell>
}

function Meaning({ word, sources }: { word: Word; sources: Source[] }) {
  return <>
    <div class="inline-actions"><span class="word-label">{field(word.category)}</span>
      <span class="word-status">重要度　{importanceNames[word.importance]}</span></div>
    {word.full_name && <p class="word-name">{word.full_name}</p>}
    {word.definition && <p class="word-definition">{word.definition}</p>}
    {word.tip && <div class="word-tip"><strong>覚えるポイント</strong><p>{word.tip}</p></div>}
    <div class="word-muted">
      {word.reason && <p>重要度の理由　{word.reason}</p>}
      {word.author === 'ai' && <p>AI生成の解説です。原題や教材と照合してください。</p>}
      {sources.map(s => {
        const q = getItemById(s.item_id)
        if (!q || q.form.version !== s.corpus_version) return <p>出典　{s.item_id}（旧版）</p>
        const { form, item } = q
        return <p>出典　<a href={'/sessions/' + s.session_id + '/items/' + item.number + '#result'}>
          {subjects[form.subject].label} {form.year}年{form.period} 問{item.number}</a>　{s.location}</p>
      })}
    </div>
  </>
}

function Logs({ rows }: { rows: History[] }) {
  return <ul class="word-list panel">{rows.slice(0, pageSize).map(r => <li>
    <a href={'/words/' + r.card_id}><div><strong>{r.term}</strong>{r.sense && '（' + r.sense + '）'}
      <small>{dateLabel(r.reviewed_at)}</small></div>
      <div><b>{ratingNames[r.rating]}</b><small>次回 {dateLabel(r.scheduled)}</small></div></a>
  </li>)}</ul>
}

export function WordHistory({ rows, page }: { rows: History[]; page: number }) {
  return <Shell active="/words/history"><h2>評価の記録</h2>
    <p class="word-muted">新しい評価から順に、日本時間で表示しています。</p>
    {rows.length ? <Logs rows={rows} /> : <p>まだ評価の記録がありません。</p>}
    <Pager path="/words/history" page={page} more={rows.length > pageSize} />
  </Shell>
}

type CardProps = { word: Word; sources: Source[]; now: number }

export function WordDetail({ word, sources, rows, now, estimate }: CardProps & { rows: History[]; estimate?: number }) {
  return <Shell active="/words"><section class="word-panel panel">
    <div class="word-between"><h2>{word.term}{word.sense && '（' + word.sense + '）'}</h2><Status word={word} now={now} /></div>
    <Meaning {...{ word, sources }} />
    {!word.definition && <>
      <p>解説を入力すると学習を始められます。手入力した内容はAIで上書きされません。</p>
      {(word.generation_until ?? 0) > now ?
        <p>生成中です。<a href={url(word)}>最新の状態を確認</a></p> : estimate !== undefined &&
          <form method="post" action={url(word) + '/generate'}>
            <input type="hidden" name="revision" value={word.revision} />
            <input type="hidden" name="estimate" value={estimate} />
            <p>AIに用語と文脈・教材の解説を送ります。費用目安 {usd(estimate)}</p>
            <button>この単語のAI解説を生成</button>
          </form>}
    </>}
    <details open={!word.definition}><summary>解説・分類を編集</summary><Editor word={word} /></details>
    <form method="post" action={url(word) + '/pause'}>
      <input type="hidden" name="revision" value={word.revision} />
      <button class="secondary">{word.paused ? '学習を再開' : '学習を一時停止'}</button>
    </form>
    <details><summary>この単語を削除</summary><p>出典と評価履歴も削除されます。元に戻せません。</p>
      <form method="post" action={url(word) + '/delete'}>
        <input type="hidden" name="revision" value={word.revision} />
        <button class="word-danger">履歴も含めて削除する</button>
      </form></details>
  </section>
  {rows.length > 0 && <><h2>最近の評価</h2><Logs rows={rows} /></>}
  </Shell>
}

function ReviewControls({ word, now }: { word: Word; now: number }) {
  const button = (grade: Grade, label: string) =>
    <button type="submit" name="rating" value={grade}>
      <span>{label}</span><small>{intervalLabel(word.memory, now, grade)}</small>
    </button>
  return <form method="post" action={url(word) + '/reviews'} data-word-review>
    <input type="hidden" name="revision" value={word.revision} />
    <input type="hidden" name="event" value={crypto.randomUUID()} />
    <div class="word-ratings">
      {button(1, '← 覚えていない')}
      {button(3, '覚えている →')}
    </div>
    <details class="word-extra">
      <summary>「難しい」「簡単」で評価</summary>
      <div class="word-ratings">{button(2, ratingNames[2])}{button(4, ratingNames[4])}</div>
    </details>
    <p role="alert" hidden data-word-error></p>
  </form>
}

export function WordStudy({ word, sources, now, summary, recorded }: Omit<CardProps, 'word'> & {
  word: Word | null; summary: WordSummary; recorded?: number
}) {
  return <Shell active="/words/study">
    <section class="word-deck" aria-label="単語学習" data-word-deck>
      {word ? <>
        <div class="word-between">
          <span class="word-status">{word.memory ? '復習' : '新しい単語'}</span>
          <span>復習 {summary.due}語　新規 {summary.fresh}語</span>
        </div>
        <div class="word-stage">
          <details class="word-card panel">
            <summary>
              <span class="word-cue">意味や役割を思い出してみましょう</span>
              <strong>{word.term}</strong>{word.sense && <span>{word.sense}</span>}
              <span class="word-flip">タップで解説を見る</span>
              <span class="word-return">タップで単語に戻る</span>
            </summary>
            <div class="word-answer"><Meaning {...{ word, sources }} /></div>
          </details>
          <span class="word-stamp" aria-hidden="true"></span>
        </div>
        <p class="word-swipe-hint word-muted" hidden>左右にスワイプ、またはボタンで評価</p>
        <ReviewControls word={word} now={now} />
        <div class="word-between">
          <a href={url(word)}>解説を編集・一時停止</a><a href="/words">あとで学ぶ</a>
        </div>
      </> : <section class="word-panel panel">
        <h2 tabindex={-1}>{summary.total ? '今の学習はここまで' : '覚えたい単語を登録しましょう'}</h2>
        {summary.upcoming && <p>次の復習　{dateLabel(summary.upcoming)}（日本時間）</p>}
        <div class="inline-actions"><a class="button" href="/words">単語一覧へ</a>
          {summary.upcoming ? <a class="button secondary" href="/words/study">復習の時間を確認</a> : <a href="/words/new">手入力で追加</a>}</div>
      </section>}
      {recorded && <p role="status" class="word-note">記録しました。次回は {dateLabel(recorded)} です。</p>}
    </section>
    {word && <script type="module" src="/word-study.js"></script>}
  </Shell>
}
