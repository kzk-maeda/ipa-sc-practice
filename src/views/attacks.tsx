import { lessons, type Attack, type Frame } from '../corpus/attacks'
import { Layout } from './layout'
import { Scene, SceneDefs } from './attack-art'

const icons = {
  play: 'M6 4l13 8-13 8z',
  pause: 'M8 5v14M16 5v14',
  replay: 'M4 4v6h6M4 10a8 8 0 1 1 1 8',
  previous: 'M5 5v14M19 5 8 12l11 7z',
  next: 'M19 5v14M5 5l11 7-11 7z',
  attack: 'M13 2 4 14h7l-1 8 10-12h-8z',
  defense: 'M12 2 3 6v5c0 5 5 9 9 11 4-2 9-6 9-11V6zM8 12l3 3 5-6',
  forward: 'M4 12h16m-7-7 7 7-7 7',
  book: 'M2 4q5-2 10 1 5-3 10-1v15q-5-2-10 1-5-3-10-1zM12 5v15',
  quiz: 'M8 5H4v16h16V5h-4M8 3h8v4H8zM8 14l3 3 5-6',
  menu: 'M4 6h.1M9 6h11M4 12h.1M9 12h11M4 18h.1M9 18h11',
}

function Icon({ name }: { name: keyof typeof icons }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d={icons[name]} />
  </svg>
}

const serial = (n: number) => String(n + 1).padStart(2, '0')
const modes = { attack: '攻撃の流れ', defense: '対策した場合' } as const
type Mode = keyof typeof modes

function Contents({ topic }: { topic: Attack }) {
  return <nav class="topic-list" aria-label="攻撃手法の一覧">
    {lessons.map((item, i) => <>
      {lessons[i - 1]?.group !== item.group && <h3>{item.group}</h3>}
      <a href={`/attacks/${item.slug}`} aria-current={item === topic ? 'page' : undefined}>
        <span aria-hidden="true">{serial(i)}</span>{item.name}
      </a>
    </>)}
  </nav>
}

function Controls() {
  return <div class="play-controls" data-controls="" hidden>
    <button type="button" data-back="" aria-label="前の場面"><Icon name="previous" /></button>
    <button type="button" data-play="" aria-label="再生">
      <span data-play-icon="play"><Icon name="play" /></span>
      <span data-play-icon="pause" hidden><Icon name="pause" /></span>
      <span data-play-icon="replay" hidden><Icon name="replay" /></span>
    </button>
    <button type="button" data-next="" aria-label="次の場面"><Icon name="next" /></button>
    <div class="stage-track" role="group" aria-label="場面を選ぶ">
      {[1, 2, 3, 4].map(n => <button type="button" data-jump="" aria-label={`場面${n}`}>
        <progress value="0" max="1" aria-hidden="true" />
      </button>)}
    </div>
    <select data-speed="" aria-label="再生速度">
      {[0.5, 1, 1.5, 2].map(n => <option value={String(n)} selected={n === 1}>{n}×</option>)}
    </select>
  </div>
}

function Caption({ mode, frame, index }: { mode: Mode; frame: Frame; index: number }) {
  return <figcaption>
    <div class="scene-heading">
      <span class="scene-number">{modes[mode]}　{index + 1} / 4</span>
      <h3>{frame.title}</h3>
    </div>
    <p>{frame.text}</p>
    {index === 3 && <button type="button" class="secondary" data-compare="">
      <Icon name="play" />{mode === 'attack' ? '対策' : '攻撃の流れ'}を最初から再生
    </button>}
  </figcaption>
}

function Player({ topic }: { topic: Attack }) {
  return <section class="panel attack-player" aria-label="攻撃と対策の比較" data-player="">
    <div class="attack-intro">
      <div class="attack-title">
        <h1>{topic.name}{'fullName' in topic && <small>{topic.fullName}</small>}</h1>
        <div data-modes="" role="group" aria-label="表示の切り替え" hidden>
          {(['attack', 'defense'] as const).map(mode => <button type="button" data-mode={mode}
            aria-pressed={mode === 'attack' ? 'true' : 'false'}><Icon name={mode} />{modes[mode]}</button>)}
        </div>
      </div>
      <p>{topic.summary}</p>
    </div>
    <SceneDefs actors={topic.actors} />
    <div class="scene-frames">
      {(['attack', 'defense'] as const).map(mode =>
        topic[mode].map((frame, index) => <figure data-frame={mode}>
          <div class="scene-stage"><Scene actors={topic.actors} frame={frame} /></div>
          <Caption {...{ mode, frame, index }} />
        </figure>))}
    </div>
    <Controls />
    <div data-announcement="" class="attack-sr" role="status" />
  </section>
}

function Checkpoint({ quiz }: { quiz: Attack['quiz'] }) {
  return <section class="panel checkpoint" aria-labelledby="check-title" data-quiz={quiz.answer}>
    <h2 id="check-title"><Icon name="quiz" />理解度チェック</h2>
    <p>{quiz.question}</p>
    <div class="check-options" hidden>
      {quiz.options.map((text, i) => <button type="button" class="secondary" aria-pressed="false">
        <span>{i === 0 ? 'ア' : 'イ'}</span>{text}
      </button>)}
    </div>
    <div class="check-feedback" role="status" />
    <div data-static-check="">
      <ol>{quiz.options.map(option => <li>{option}</li>)}</ol>
      <details><summary>正答と解説を見る</summary><p>正答は「{quiz.options[quiz.answer]}」です。</p><p data-why="">{quiz.why}</p></details>
    </div>
  </section>
}

export function AttackLesson({ topic }: { topic: Attack }) {
  const i = lessons.indexOf(topic)
  const next = lessons[(i + 1) % lessons.length]
  const title = '攻撃手法の図解'
  return <Layout title={`${topic.name} | ${title}`} active="attacks" subject="A-2">
    <div class="attack-layout">
      <aside class="panel topic-sidebar">
        <h2><Icon name="book" />{title}</h2>
        <Contents topic={topic} />
      </aside>
      <details class="panel topic-picker">
        <summary><Icon name="menu" />{title}<span>テーマを選ぶ　{serial(i)} / {lessons.length}</span></summary>
        <Contents topic={topic} />
      </details>
      <article class="attack-lesson">
        <Player topic={topic} />
        <section class="attack-point" aria-labelledby="point-title">
          <h2 id="point-title"><Icon name="book" />試験のポイント</h2>
          <p>{topic.takeaway}</p>
          {['xss', 'csrf'].includes(topic.slug) &&
            <a href={`/attacks/${topic.slug === 'xss' ? 'csrf' : 'xss'}`}>{topic.slug === 'xss' ? 'CSRF' : 'XSS'}の図解と比べる</a>}
        </section>
        <Checkpoint quiz={topic.quiz} />
        <nav class="lesson-footer" aria-label="次の学習">
          <a href="/catalog?subject=a2">午前Ⅱを演習する</a>
          <a href={`/attacks/${next.slug}`}>{i + 1 === lessons.length ? '最初のテーマ' : '次のテーマ'}　{next.name}<Icon name="forward" /></a>
        </nav>
      </article>
    </div>
    <script src="/attacks.js" defer></script>
  </Layout>
}
