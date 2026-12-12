const panel = document.querySelector('[data-exam-date]')
if (panel) {
  const key = panel.dataset.examDate
  const field = panel.querySelector('input')
  const summary = panel.querySelector('summary')
  const clear = panel.querySelector('button[type=button]')
  const notice = panel.querySelector('[role=status]')
  const day = 86_400_000
  const today = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10)
  let saved = ''

  function refresh() {
    field.min = today()
    clear.hidden = !saved
    const left = (Date.parse(saved) - Date.parse(field.min)) / day
    summary.textContent = !saved ? '試験日を設定' : left > 0 ? `試験日まであと${left}日` :
      left === 0 ? '今日は試験日です' : '次の試験日を設定'
  }

  function save(value) {
    try {
      if (value) localStorage.setItem(key, value)
      else localStorage.removeItem(key)
    } catch {
      notice.textContent = 'このブラウザでは試験日を保存できません。'
      return
    }
    saved = field.value = value
    refresh()
    panel.open = false
  }

  try {
    field.value = localStorage.getItem(key) || ''
    saved = field.value
  } catch {
    notice.textContent = 'このブラウザでは試験日を読み込めません。'
  }
  panel.querySelector('form').addEventListener('submit', event => {
    event.preventDefault()
    save(field.value)
  })
  clear.addEventListener('click', () => save(''))
  window.addEventListener('pageshow', refresh)
  document.addEventListener('visibilitychange', refresh)
  setInterval(refresh, 60_000)
  refresh()
  panel.hidden = false
}
