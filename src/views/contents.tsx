import { subjects } from '../corpus/catalog'
import { collections, collectionUrl, lessonUrl, relatedLessons } from '../contents/catalog'
import type { Collection, Lesson, Quiz } from '../contents/types'
import { AttackPlayer } from './attacks'
import { Icon } from './content-icon'
import { SequenceDiagram } from './sequence-diagram'
import { Layout } from './layout'

const serial = (n: number) => String(n + 1).padStart(2, '0')

function Checkpoint({ quiz }: { quiz: Quiz }) {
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

function LessonCard({ collection, lesson }: { collection: Collection; lesson: Lesson }) {
  const diagram = lesson.kind === 'attack-diagram' || !!lesson.exchange
  return <a class="panel lesson-card" href={lessonUrl(collection, lesson.slug)}>
    <div class="card-meta">
      <span class={diagram ? 'diagram-tag' : 'article-tag'}>
        <Icon name={diagram ? 'diagram' : 'book'} />{diagram ? '図解' : '読み物'}
      </span>
      {lesson.group}
      <Icon name="forward" />
    </div>
    <h3>{lesson.name}</h3>
    <p>{lesson.summary}</p>
  </a>
}

export function ContentIndex({ selected }: { selected?: Collection }) {
  const count = collections.reduce((total, collection) => total + collection.lessons.length, 0)
  return <Layout title={selected ? `${selected.title} | コンテンツ` : 'コンテンツ'} active="contents"
    subject={selected?.subject} stylesheets={['/contents.css']}>
    <header class="page-heading">
      <h1>コンテンツ</h1>
      <p>{collections.length}分野・全{count}テーマ</p>
    </header>
    <nav class="collection-filter" aria-label="分野で絞り込む">
      <a href="/contents" aria-current={!selected ? 'page' : undefined}>すべて</a>
      {collections.map(item => <a href={collectionUrl(item)} aria-current={item === selected ? 'page' : undefined}>
        {item.title}<span>{item.lessons.length}</span>
      </a>)}
    </nav>
    {(selected ? [selected] : collections).map(collection =>
      <section class="collection" aria-labelledby={`field-${collection.slug}`}>
        <h2 id={`field-${collection.slug}`}>{collection.title}</h2>
        <p>{collection.description}</p>
        <div class="lesson-cards">
          {collection.lessons.map(lesson => <LessonCard collection={collection} lesson={lesson} />)}
        </div>
      </section>)}
  </Layout>
}

type LessonProps = { collection: Collection; lesson: Lesson }

function TopicList({ collection, lesson }: LessonProps) {
  return <nav class="topic-list" aria-label={`${collection.title}の一覧`}>
    {collection.lessons.map((item, i) => <>
      {item.group && collection.lessons[i - 1]?.group !== item.group && <h3>{item.group}</h3>}
      <a href={lessonUrl(collection, item.slug)} aria-current={item === lesson ? 'page' : undefined}>
        <span aria-hidden="true">{serial(i)}</span>{item.name}
      </a>
    </>)}
  </nav>
}

function Reading({ lesson }: { lesson: Extract<Lesson, { kind: 'article' }> }) {
  return <section class="panel reading">
    <header>
      {lesson.group && <p class="eyebrow">{lesson.group}</p>}
      <h1>{lesson.name}{lesson.fullName && <small>{lesson.fullName}</small>}</h1>
      <p>{lesson.summary}</p>
    </header>
    {lesson.exchange && <SequenceDiagram exchange={lesson.exchange} />}
    {lesson.sections.map(section => <section>
      <h2>{section.heading}</h2>
      <p>{section.text}</p>
    </section>)}
  </section>
}

export function LessonPage({ collection, lesson }: LessonProps) {
  const { title, lessons, subject } = collection
  const related = relatedLessons(collection, lesson)
  const i = lessons.indexOf(lesson)
  const next = lessons[(i + 1) % lessons.length]
  const diagram = lesson.kind === 'attack-diagram'
  return <Layout title={`${lesson.name} | ${title}`} active="contents" subject={subject}
    stylesheets={diagram ? ['/contents.css', '/attacks.css'] : ['/contents.css']}>
    <nav class="lesson-trail" aria-label="パンくず">
      <a href="/contents">コンテンツ</a><span aria-hidden="true">/</span>
      <a href={collectionUrl(collection)}>{title}</a>
    </nav>
    <div class="lesson-layout">
      <aside class="panel topic-sidebar">
        <h2><Icon name="book" />{title}</h2>
        <TopicList collection={collection} lesson={lesson} />
      </aside>
      <details class="panel topic-picker">
        <summary><Icon name="menu" />{title}<span>テーマを選ぶ　{i + 1} / {lessons.length}</span></summary>
        <TopicList collection={collection} lesson={lesson} />
      </details>
      <article class="lesson-body">
        {diagram ? <AttackPlayer topic={lesson} /> : <Reading lesson={lesson} />}
        {diagram && lesson.sections && <section class="panel reading technical" aria-labelledby="technical-title">
          <h2 id="technical-title"><Icon name="diagram" />技術解説</h2>
          {lesson.sections.map(section => <section>
            <h3>{section.heading}</h3>
            <p>{section.text}</p>
          </section>)}
        </section>}
        {(lesson.takeaway || !!related?.length) && <section class="lesson-point" aria-labelledby="point-title">
          <h2 id="point-title"><Icon name="book" />試験のポイント</h2>
          {lesson.takeaway && <p>{lesson.takeaway}</p>}
          {related?.map(link => <a href={link.href}>{link.label}</a>)}
        </section>}
        {lesson.quiz && <Checkpoint quiz={lesson.quiz} />}
        {!!lesson.sources?.length && <section class="lesson-sources">
          <h2>参考資料</h2>
          <ul>{lesson.sources.map(source => <li><a href={source.url}>{source.title}</a></li>)}</ul>
        </section>}
        <nav class="lesson-footer" aria-label="次の学習">
          {subject && <a href={`/catalog?subject=${subjects[subject].slug}`}>{subjects[subject].label}を演習する</a>}
          {lessons.length > 1
            ? <a href={lessonUrl(collection, next.slug)}>{i + 1 === lessons.length ? '最初のテーマ' : '次のテーマ'}　{next.name}<Icon name="forward" /></a>
            : <a href="/contents">コンテンツ一覧へ<Icon name="forward" /></a>}
        </nav>
      </article>
    </div>
    {diagram && <script src="/attacks.js" defer></script>}
    {lesson.quiz && <script src="/quiz.js" defer></script>}
  </Layout>
}
