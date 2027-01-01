// Grading and question links can replace the current article in place.
const layout = document.querySelector('.study-layout')
let current
function mount() {
  current?.abort()
  const picker = layout.querySelector('[data-word-picker]')
  if (!picker) return
  current = new AbortController()
  bindPicker(picker, current.signal)
}
if (layout) {
  new MutationObserver(mount).observe(layout, { childList: true })
  mount()
}

function option(name, value, title, checked = false) {
  const label = document.createElement('label')
  const box = document.createElement('input')
  box.type = 'checkbox'
  box.name = name
  box.value = value
  box.checked = checked
  label.append(box, title)
  return label
}

function countWords(form) {
  return form.getAll('candidate').length + form.getAll('ocr').length +
    form.getAll('excerpt').length + Number(!!form.get('term').trim())
}

// Collect accepted selections in the form, separate from OCR results and the editable term.
function bindSelections(picker, signal) {
  const question = picker.closest('.question-inner')
  const excerpts = picker.querySelector('[data-word-excerpts]')
  const buttons = question.querySelectorAll('[data-word-selection]')
  const chat = question.querySelector('.chat-words')
  const view = chat?.querySelector('[data-view-words]')
  const normalize = text => text.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
  let selection = ''

  function refresh() {
    for (const button of buttons) {
      button.hidden = !selection
      const term = document.createElement('span')
      term.textContent = '「' + selection + '」'
      button.replaceChildren(term, 'を候補に追加')
    }
    if (chat) {
      const count = countWords(new FormData(picker))
      view.hidden = !count
      view.textContent = '単語候補を見る（' + count + '）'
      chat.hidden = picker.hidden || picker.inert || (!selection && !count)
    }
  }

  document.addEventListener('selectionchange', () => {
    const range = window.getSelection()
    if (!range || range.isCollapsed) return
    if (!question.contains(range.anchorNode) || !question.contains(range.focusNode) ||
        picker.contains(range.anchorNode) || picker.contains(range.focusNode) ||
        chat?.contains(range.anchorNode) || chat?.contains(range.focusNode)) return
    const text = range.toString().replace(/\s+/g, ' ').trim()
    selection = text.length <= 80 ? text : ''
    refresh()
  }, { signal })

  function collect() {
    if (!selection || picker.hidden || picker.inert) return
    const key = normalize(selection)
    const matches = Array.from(picker.querySelectorAll('[type=checkbox]')).filter(box =>
      normalize(box.name === 'excerpt' ? box.value : JSON.parse(box.value)[0]) === key)
    // Do not choose between two senses of the same abbreviation on the learner's behalf.
    const existing = matches.find(box => box.name === 'excerpt') ?? (matches.length === 1 && matches[0])
    if (existing) existing.checked = true
    else if (normalize(picker.elements.term.value) !== key && !matches.some(box => box.checked)) {
      excerpts.querySelector('.word-options').append(option('excerpt', selection, selection, true))
      excerpts.hidden = false
    }
    selection = ''
    refresh()
  }
  for (const button of buttons) button.addEventListener('click', collect, { signal })
  view?.addEventListener('click', () => {
    question.querySelector('[data-close]').click()
    const details = picker.closest('details')
    details.open = true
    details.querySelector('summary').focus()
    details.scrollIntoView({ block: 'center' })
  }, { signal })
  picker.addEventListener('input', refresh)
  picker.addEventListener('reset', () => {
    excerpts.querySelector('.word-options').replaceChildren()
    excerpts.hidden = true
    selection = ''
  })
  refresh()
  return refresh
}

function bindPicker(picker, signal) {
  const preview = layout.querySelector('[data-word-preview]')
  const progress = layout.querySelector('[data-word-progress]')
  const study = layout.querySelector('[data-word-study]')
  const storageKey = 'word-registration:' + location.pathname
  const refreshSelections = bindSelections(picker, signal)

  picker.addEventListener('words-scanned', async event => {
    const status = picker.querySelector('[data-word-scan-status]')
    try {
      const { extract } = await import('/vendor/catalog.js')
      const words = extract(event.detail)
      const options = picker.querySelector('[data-word-options]')
      options.replaceChildren()
      for (const { term, sense } of words) {
        options.append(option('ocr', JSON.stringify([term, sense]), term + (sense ? '（' + sense + '）' : '')))
      }
      refreshSelections()
      status.textContent = words.length ? '原本と照合し、正しい候補だけを選んでください。同じ略語は文脈を確認してください。' :
        '候補が見つかりませんでした。手入力で追加できます。'
    } catch {
      status.textContent = '候補を取得できませんでした。手入力で追加できます。'
    }
  })

  function show({ created, pending, drafts, ready }) {
    progress.textContent = created ? '新規 ' + created + '語を登録しました。' +
      (pending ? '解説を生成中です。次の問題に進めます。' : '') +
      (drafts ? drafts + '語は解説待ちです。単語帳で再生成または編集できます。' : '') :
      '登録済みの単語です。解説と履歴を維持しました。'
    study.hidden = !ready
    if (!pending) {
      try { sessionStorage.removeItem(storageKey) } catch {}
    }
  }

  function choose() {
    picker.hidden = false
    refreshSelections()
    preview.replaceChildren()
  }

  let watching
  async function resume(id) {
    if (!id || watching !== id || signal.aborted) return
    try {
      const response = await fetch('/words/registrations/' + encodeURIComponent(id))
      if (!response.ok || watching !== id) return
      const result = await response.json()
      if (watching !== id) return
      show(result)
      if (result.pending) setTimeout(() => resume(id), 3000)
    } catch {
      progress.textContent = '単語帳で登録状況を確認できます。'
    }
  }

  try {
    watching = sessionStorage.getItem(storageKey)
    void resume(watching)
  } catch {}

  picker.addEventListener('submit', async event => {
    event.preventDefault()
    const form = new FormData(picker)
    const count = countWords(form)
    watching = null
    if (!count || count > 8) {
      progress.textContent = '1〜8語を選んでください。'
      return
    }
    picker.inert = true
    refreshSelections()
    progress.textContent = '登録内容を確認中…'
    try {
      const response = await fetch(picker.action, { method: 'POST', body: form, headers: { 'X-Word-Preview': 'inline' } })
      if (!response.ok || response.redirected) throw new Error()
      const doc = new DOMParser().parseFromString(await response.text(), 'text/html')
      const confirmation = doc.querySelector('[data-word-confirm]')
      if (!confirmation) throw new Error()
      confirmation.querySelector('[data-word-back]').addEventListener('click', e => { e.preventDefault(); choose() })
      preview.replaceChildren(confirmation)
      picker.hidden = true
      progress.textContent = ''
      confirmation.querySelector('button').focus()
    } catch {
      progress.textContent = '確認できませんでした。単語や文字数を確認してください。'
    } finally {
      picker.inert = false
      refreshSelections()
    }
  })

  preview.addEventListener('submit', async event => {
    event.preventDefault()
    const form = event.target
    const data = new FormData(form)
    const id = data.get('requestId')
    const button = form.querySelector('button')
    button.disabled = true
    watching = id
    try { sessionStorage.setItem(storageKey, id) } catch {}
    progress.textContent = '登録中…'
    try {
      const response = await fetch(form.action, { method: 'POST', body: data, keepalive: true,
        headers: { Accept: 'application/x-ndjson' } })
      if (!response.ok || response.redirected) throw new Error()
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let result
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop()
        for (const line of lines) {
          result = JSON.parse(line)
          show(result)
        }
      }
      if (!result) throw new Error()
      if (result.pending) void resume(id)
      picker.reset()
      choose()
    } catch {
      progress.textContent = '登録を確認できません。単語帳を開いて確認してください。'
      button.disabled = false
      void resume(id)
    }
  })
}
