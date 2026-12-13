const form = document.querySelector('[data-draft]')
if (form) {
  const fields = [...form.querySelectorAll('textarea')]
  const revision = form.elements.revision
  const key = 'afternoon:' + form.elements.draftKey.value
  const status = form.querySelector('[data-draft-status]')
  const badge = document.querySelector('[data-draft-badge]')
  const conflict = form.querySelector('[data-draft-conflict]')
  const values = () => fields.map(field => field.value)
  const normalize = answers => JSON.stringify(answers.map(answer => answer.trim()))
  let saved = normalize(fields.map(field => field.defaultValue))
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
    for (const field of fields) field.readOnly = locked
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
    if (!answers.some(answer => answer.trim())) {
      notify('答案を少なくとも1か所に入力してください。', true)
      return
    }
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
    if (Array.isArray(local?.answers) && local.answers.length === fields.length &&
        local.answers.every((text, i) => typeof text === 'string' && text.length <= fields[i].maxLength)) {
      if (normalize(local.answers) === saved) sessionStorage.removeItem(key)
      else {
        fields.forEach((field, i) => { field.value = local.answers[i] })
        if (local.revision !== revision.value) stop('保存済みの答案が変更されました。')
        else {
          notify('このタブの未保存の答案を復元しました。')
          schedule()
        }
      }
    }
  } catch { /* Ignore unreadable or blocked session storage. */ }
}
