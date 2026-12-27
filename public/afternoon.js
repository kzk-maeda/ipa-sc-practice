// The enhanced editor can show one section at a time. All answers
// remain in the same form and are available to a plain HTML submission.
function setupSections(form) {
  const parts = [...form.querySelectorAll('[data-part]')]
  const tabs = [...form.querySelectorAll('[data-tab]')]
  const slots = [...form.querySelectorAll('[data-slot]')]
  const list = form.querySelector('[data-list]')
  const advance = form.querySelector('[data-advance]')
  const missing = form.querySelector('[data-missing]')
  const panel = document.querySelector('#answer-panel')
  const filled = slot => {
    const control = slot.querySelector('select, textarea, input[type=text]')
    return control ? !!control.value.trim() : !!slot.querySelector('input:checked')
  }
  let current = 0
  let overview = false

  function show(index, all = false) {
    current = index
    overview = all
    parts.forEach((part, i) => {
      part.hidden = !all && i !== index
      if (!all && i === index) tabs[i].setAttribute('aria-current', 'step')
      else tabs[i].removeAttribute('aria-current')
    })
    list.setAttribute('aria-pressed', String(all))
    list.textContent = all ? '設問ごとに表示' : '答案一覧'
    advance.hidden = all || index === parts.length - 1
  }

  function update() {
    let total = 0
    parts.forEach((part, index) => {
      const group = [...part.querySelectorAll('[data-slot]')]
      const count = group.filter(filled).length
      total += count
      tabs[index].querySelector('span').textContent = count + ' / ' + group.length
      tabs[index].classList.toggle('complete', count === group.length)
    })
    form.querySelector('progress').value = total
    form.querySelector('[data-progress]').textContent = total + ' / ' + slots.length + ' 欄'
    missing.disabled = total === slots.length
    missing.textContent = missing.disabled ? '入力完了' : '未入力へ ↓'
    for (const field of form.querySelectorAll('[data-limit]')) {
      const limit = Number(field.dataset.limit)
      const size = [...field.value.trim()].length
      const count = field.closest('[data-slot]').querySelector('[data-count]')
      if (count) {
        count.textContent = size + ' / ' + limit + '字'
        count.classList.toggle('error', size > limit)
      }
      field.setCustomValidity(size > limit ? limit + '字以内で入力してください。' : '')
    }
    for (const button of form.querySelectorAll('[data-clear]')) button.hidden = !filled(button.closest('[data-slot]'))
  }

  function reveal(slot) {
    if (!overview) show(parts.indexOf(slot.closest('[data-part]')))
    slot.scrollIntoView({ block: 'center' })
    slot.querySelector('input, textarea, select').focus({ preventScroll: true })
  }
  form.addEventListener('invalid', event => {
    const slot = event.target.closest('[data-slot]')
    if (slot) reveal(slot)
  }, true)
  tabs.forEach((tab, i) => tab.addEventListener('click', event => {
    event.preventDefault()
    show(i)
  }))
  list.addEventListener('click', () => {
    show(current, !overview)
    panel.scrollIntoView()
  })
  advance.addEventListener('click', () => {
    show(current + 1)
    panel.scrollIntoView()
    tabs[current].focus({ preventScroll: true })
  })
  missing.addEventListener('click', () => {
    const start = slots.indexOf(parts[current].querySelector('[data-slot]'))
    const slot = [...slots.slice(start), ...slots.slice(0, start)].find(slot => !filled(slot))
    if (slot) reveal(slot)
  })
  for (const button of form.querySelectorAll('[data-clear]')) {
    button.addEventListener('click', () => {
      const input = button.closest('[data-slot]').querySelector('input:checked')
      if (input) {
        input.checked = false
        input.focus()
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }
    })
  }
  form.querySelector('[data-navigation]').hidden = missing.hidden = false
  form.addEventListener('input', update)
  update()
  const first = parts.findIndex(part => ![...part.querySelectorAll('[data-slot]')].every(filled))
  show(Math.max(0, first))
}

const jump = document.querySelector('.pm-jump')
if (jump) {
  const panel = document.querySelector('#answer-panel')
  const mark = () => {
    const editing = panel.getBoundingClientRect().top <= innerHeight / 2
    for (const link of jump.querySelectorAll('a')) {
      if ((link.hash === '#answer-panel') === editing) link.setAttribute('aria-current', 'location')
      else link.removeAttribute('aria-current')
    }
  }
  window.addEventListener('scroll', mark, { passive: true })
  mark()
}

const form = document.querySelector('[data-draft]')
if (form) {
  const fields = [...form.querySelectorAll('textarea, select, input:not([type=hidden])')]
  const legacy = [...form.querySelectorAll('[data-legacy] textarea')]
  const revision = form.elements.revision
  const key = 'afternoon:' + form.elements.draftKey.value
  const status = form.querySelector('[data-draft-status]')
  const badge = document.querySelector('[data-draft-badge]')
  const conflict = form.querySelector('[data-draft-conflict]')
  // Key the recovery copy by stable field names. Radio and checkbox groups
  // share a name and are always restored in the order printed in the booklet.
  function values(initial = false) {
    const data = {}
    for (const field of fields) {
      if (field.type === 'radio' || field.type === 'checkbox') {
        data[field.name] ??= []
        if (initial ? field.defaultChecked : field.checked) data[field.name].push(field.value)
      } else if (initial && field.tagName === 'SELECT') {
        data[field.name] = [...field.options].find(option => option.defaultSelected)?.value ?? ''
      } else data[field.name] = initial ? field.defaultValue : field.value
    }
    return data
  }
  const normalize = data => JSON.stringify(data, (_, value) => typeof value === 'string' ? value.trim() : value)
  let saved = normalize(values(true))
  let timer, saving
  let submitting = false

  function notify(message, error = false) {
    document.querySelector('.save-notice')?.remove()
    status.classList.toggle('error', error)
    status.textContent = message
  }

  // Keep only unsaved edits, isolated by learner, question and browser tab.
  function remember() {
    const answers = values()
    try {
      if (!saving && normalize(answers) === saved) sessionStorage.removeItem(key)
      else sessionStorage.setItem(key, JSON.stringify({ revision: revision.value, answers }))
    } catch { /* Server saves also work with storage disabled. */ }
  }

  function lockEditor(locked) {
    for (const field of fields) {
      if (field.type === 'text' || field.tagName === 'TEXTAREA') field.readOnly = locked
      else field.inert = locked // Keep the checked values in FormData during a manual save.
    }
    for (const clear of form.querySelectorAll('[data-clear]')) clear.disabled = locked
    for (const button of form.querySelectorAll('[name=intent]')) button.disabled = locked
  }

  function stop(message) {
    lockEditor(true)
    conflict.hidden = false
    badge.textContent = '未保存'
    notify(message + '自動保存を停止しました。必要な入力をコピーしてください。', true)
  }

  conflict.querySelector('button').addEventListener('click', () => {
    if (!confirm('このタブの未保存の変更を破棄しますか？')) return
    try { sessionStorage.removeItem(key) } catch { /* Storage unavailable. */ }
    location.replace(form.action)
  })

  async function send(intent) {
    const answers = values()
    if (!Object.values(answers).some(value => Array.isArray(value) ? value.length : value.trim())) {
      notify('答案を少なくとも1か所に入力してください。', true)
      return
    }
    const invalid = fields.find(field => field.validationMessage)
    if (invalid) return notify(invalid.validationMessage, true)
    const body = new FormData(form)
    body.set('intent', intent)
    notify('保存中…')
    try {
      const response = await fetch(form.action, {
        method: 'POST', body, headers: { Accept: 'application/json' }, keepalive: true,
      })
      const result = await response.json()
      if (response.status === 409) return stop(result.error)
      if (response.status === 400) return notify(result.error, true)
      if (!response.ok || !Number.isInteger(result.revision)) throw new Error('Draft not saved')
      revision.value = String(result.revision)
      saved = normalize(answers)
      badge.textContent = result.label
      if (normalize(values()) === saved) {
        notify(submitting ? '保存しました。' : '自動保存しました。')
        if (intent === 'compare') location.assign(form.action + '?saved=1&view=answers')
      } else {
        notify('未保存の変更があります。')
        schedule()
      }
    } catch {
      notify('保存できませんでした。接続を確認し、「下書きを保存」で再試行してください。', true)
    }
  }

  function schedule() {
    clearTimeout(timer)
    timer = setTimeout(autosave, 1200)
  }

  async function autosave() {
    if (submitting || saving || !conflict.hidden || normalize(values()) === saved) return
    saving = send('draft')
    await saving
    saving = undefined
    remember()
  }

  // Wait for any earlier write before capturing the revision for a manual save.
  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (submitting || !conflict.hidden) return
    submitting = true
    lockEditor(true)
    clearTimeout(timer)
    await saving
    if (conflict.hidden) await send(event.submitter?.value || 'draft')
    submitting = false
    if (conflict.hidden) lockEditor(false)
    remember()
  })

  form.addEventListener('input', event => {
    remember()
    notify(!saving && normalize(values()) === saved ? '変更はありません。' : '未保存の変更があります。')
    if (event.isComposing) clearTimeout(timer)
    else schedule()
  })
  form.addEventListener('compositionend', schedule)
  window.addEventListener('online', autosave)
  window.addEventListener('pagehide', autosave)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void autosave()
  })

  try {
    const local = JSON.parse(sessionStorage.getItem(key))
    if (local?.answers) {
      const data = local.answers
      const old = Array.isArray(data)
      const restored = values(true)
      if (old && data.length !== legacy.length) throw new Error('Unknown draft')
      for (const name of Object.keys(restored)) {
        const value = old ? data[legacy.findIndex(field => field.name === name)] : data[name]
        if (old && value === undefined) continue
        if (Array.isArray(restored[name]) ? !Array.isArray(value) : typeof value !== 'string') {
          throw new Error('Invalid draft')
        }
        restored[name] = value
      }
      if (normalize(restored) === saved) sessionStorage.removeItem(key)
      else {
        for (const field of fields) {
          const value = restored[field.name]
          if (Array.isArray(value)) field.checked = value.includes(field.value)
          else field.value = value
        }
        for (const field of legacy) {
          if (!field.value) continue
          const details = field.closest('[data-legacy]')
          details.hidden = false
          details.open = true
        }
        if (local.revision !== revision.value) stop('保存済みの答案が変更されました。')
        else {
          notify('このタブの未保存の答案を復元しました。')
          schedule()
        }
      }
    }
  } catch { /* Ignore unreadable or blocked session storage. */ }
  setupSections(form)
}
