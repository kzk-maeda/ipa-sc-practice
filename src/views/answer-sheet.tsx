import { sectionsFor, type AnswerField } from '../corpus/afternoon-fields'
import { asSheet, defaultLimit, type Answers } from '../study/afternoon-answers'

type Props = { paperId: string; number: number; answers: Answers }

function Count({ value, limit }: { value: string; limit: number }) {
  return <span class="pm-count" data-count>{[...value].length} / {limit}字</span>
}

function Field({ section, field, value }: { section: number; field: AnswerField; value: string }) {
  const { id, options, label, kind, limit } = field
  const name = '設問' + section + ' ' + label
  const multiple = kind === 'multiple'
  const buttons = options && (multiple || options.length === 2)
  const wide = options?.some(value => value.length > 5)
  const caption = <span class="pm-caption">
    <span>{label}</span>
    {field.unordered && <span class="pm-note">{field.unordered}は順不同</span>}
    {limit && <Count value={value} limit={limit} />}
  </span>
  const attrs = { id, name: id, 'aria-label': name }
  return <div data-slot={id} data-wide={wide ? 'true' : undefined} class={'pm-field pm-' + kind}>
    {buttons ? <fieldset>
      <legend>{caption}</legend>
      <div class="pm-options">{options.map(option =>
        <label key={option}><input type={multiple ? 'checkbox' : 'radio'} name={id} value={option}
          aria-label={name + ' ' + option} checked={value.split('、').includes(option)} />{option}</label>)}</div>
      {!multiple && <button type="button" data-clear class="pm-link pm-clear" aria-label={name + ' の選択を解除'} hidden>解除</button>}
    </fieldset> : <>
      <label for={id}>{caption}</label>
      {options ? <select {...attrs}><option value="">未選択</option>
        {options.map(option => <option key={option} value={option} selected={value === option}>{option}</option>)}</select>
        : kind === 'short' ? <input {...attrs} type="text" value={value} data-limit={limit ?? defaultLimit} />
        : <textarea {...attrs} data-limit={limit ?? defaultLimit} rows={limit && limit <= 20 ? 2 : 3}>{value}</textarea>}
    </>}
  </div>
}

function PermissionTable({ fields, answers, section }: { fields: AnswerField[]; answers: Record<string, string>; section: number }) {
  const rows = new Set(fields.map(field => field.cell!.row))
  const columns = new Set(fields.map(field => field.cell!.column))
  return <table class="pm-permissions">
    <caption>（2）権限の設定</caption>
    <thead><tr><th scope="col">所属組織</th>{[...columns].map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
    <tbody>{[...rows].map(row => <tr key={row}>
      <th scope="row">{row}</th>
      {fields.filter(field => field.cell!.row === row).map(field =>
        <td key={field.id} data-slot={field.id}>
          <select name={field.id} aria-label={'設問' + section + ' ' + field.label}>
            <option value="">―</option>
            {field.options?.map(option => <option key={option} value={option} selected={answers[field.id] === option}>{option}</option>)}
          </select>
        </td>)}
    </tr>)}</tbody>
  </table>
}

export function AnswerEditor({ paperId, number, answers, source }: Props & { source: string }) {
  const sections = sectionsFor(paperId, number)
  const sheet = asSheet(answers)
  const count = (fields: AnswerField[]) => fields.filter(field => sheet.fields[field.id]).length
  const all = sections.flatMap(section => section.fields)
  return <>
    <input type="hidden" name="format" value="fields-v1" />
    <div class="pm-overview">
      <div class="pm-total"><b data-progress>{count(all)} / {all.length} 欄</b>
        <progress aria-label="入力済みの欄" value={count(all)} max={all.length} />
        <button type="button" class="pm-link" data-missing hidden>未入力へ ↓</button>
      </div>
      <nav class="pm-tabs" aria-label="設問ごとの入力状況">{sections.map(({ number, fields }) =>
        <a key={number} href={'#part-' + number} data-tab={number}>設問{number}
          <span>{count(fields)} / {fields.length}</span>
        </a>)}</nav>
    </div>
    <div data-parts>
      {sections.map(({ number, fields }) => {
        const old = sheet.legacy[number - 1]
        const cells = fields.filter(field => field.cell)
        const pages = [...new Set(fields.map(field => field.page))]
        return <section key={number} id={'part-' + number} data-part={number} class="pm-part">
          <div class="pm-section-title"><h3>設問{number}</h3>
            {pages.map(page => <a key={page} data-open-page={page} href={source + '#page=' + page}
              target="_blank" rel="noopener noreferrer">設問を見る p.{page}</a>)}</div>
          <details data-legacy hidden={!old} open={!!old}>
            <summary>以前の答案（設問単位）</summary>
            <textarea aria-label={'設問' + number + ' の以前の答案'} name={'answer' + number} rows={3}
              maxlength={defaultLimit}>{old}</textarea>
          </details>
          {fields.filter(field => !field.cell).map(field =>
            <Field key={field.id} section={number} field={field} value={sheet.fields[field.id] ?? ''} />)}
          {!!cells.length && <PermissionTable fields={cells} answers={sheet.fields} section={number} />}
        </section>
      })}
    </div>
    <div class="pm-actions" data-navigation hidden>
      <button type="button" class="pm-link" data-list aria-pressed="false">答案一覧</button>
      <button type="button" class="secondary" data-advance>次の設問 →</button>
    </div>
  </>
}

export function WrittenAnswers({ paperId, number, answers }: Props) {
  const sheet = asSheet(answers)
  return <div class="pm-review">{sectionsFor(paperId, number).map(({ number, fields }) => {
    const old = sheet.legacy[number - 1]
    return <section key={number}>
      <h3>設問{number}</h3>
      {old && <div class="pm-old"><small>以前の答案（設問単位）</small><p>{old}</p></div>}
      <dl>{fields.map(field => {
        const value = sheet.fields[field.id]
        return <div key={field.id} class={field.limit || field.kind === 'written' || field.unordered ? undefined : 'pm-brief'}>
          <dt>{field.label}{field.unordered && <small>（{field.unordered}は順不同）</small>}
            {field.limit && <Count value={value ?? ''} limit={field.limit} />}</dt>
          <dd>{value || <span class="muted">未回答</span>}</dd>
        </div>
      })}</dl>
    </section>
  })}</div>
}
