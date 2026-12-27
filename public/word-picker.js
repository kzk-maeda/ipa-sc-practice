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

function bindPicker(picker, signal) {
  const preview = layout.querySelector('[data-word-preview]')
  const progress = layout.querySelector('[data-word-progress]')
  const study = layout.querySelector('[data-word-study]')
  const select = picker.querySelector('[data-word-selection]')
  const storageKey = 'word-registration:' + location.pathname
  let selection = ''

  document.addEventListener('selectionchange', () => {
    const range = window.getSelection()
    if (!range?.toString().trim()) return
    const question = picker.closest('.question-inner')
    if (!question || !question.contains(range.anchorNode) || !question.contains(range.focusNode) ||
        picker.contains(range.anchorNode) || picker.contains(range.focusNode)) return
    const text = range.toString().replace(/\s+/g, ' ').trim()
    if (text.length > 80) return
    selection = text
    select.hidden = false
    select.textContent = '「' + text + '」を追加欄へ'
  }, { signal })
  select.addEventListener('click', () => {
    picker.elements.term.value = selection
    select.hidden = true
  })

  picker.addEventListener('words-scanned', async event => {
    const status = picker.querySelector('[data-word-scan-status]')
    try {
      const { extract } = await import('/vendor/catalog.js')
      const words = extract(event.detail)
      const options = picker.querySelector('[data-word-options]')
      options.replaceChildren()
      for (const { term, sense } of words) {
        const label = document.createElement('label')
        const box = document.createElement('input')
        box.type = 'checkbox'
        box.name = 'ocr'
        box.value = JSON.stringify([term, sense])
        label.append(box, term + (sense ? '（' + sense + '）' : ''))
        options.append(label)
      }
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
    const count = form.getAll('candidate').length + form.getAll('ocr').length + Number(!!form.get('term').trim())
    watching = null
    if (!count || count > 8) {
      progress.textContent = '1〜8語を選んでください。'
      return
    }
    const button = picker.querySelector('[type=submit]')
    button.disabled = true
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
      button.disabled = false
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
