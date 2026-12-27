// Keep the exercise usable alongside a modeless chat, including during streaming.
const clamp = (n, min, max) => Math.max(min, Math.min(n, max))

function position(dialog, box) {
  const viewport = window.visualViewport
  const x = viewport?.offsetLeft ?? 0
  const y = viewport?.offsetTop ?? 0
  const width = (viewport?.width ?? innerWidth) - 16
  const height = (viewport?.height ?? innerHeight) - 16
  const full = dialog.classList.contains('expanded')
  const w = full ? width : Math.min(width, Math.max(320, box.width))
  const h = full ? height : Math.min(height, Math.max(350, box.height))
  dialog.style.width = w + 'px'
  dialog.style.height = h + 'px'
  dialog.style.left = x + 8 + clamp(box.left, 0, width - w) + 'px'
  dialog.style.top = y + 8 + clamp(box.top, 0, height - h) + 'px'
}

function drag(handle, update) {
  handle.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest('button')) return
    event.preventDefault()
    handle.setPointerCapture(event.pointerId)
    let x = event.clientX
    let y = event.clientY
    handle.onpointermove = move => {
      if (move.pointerId !== event.pointerId) return
      update(move.clientX - x, move.clientY - y)
      x = move.clientX
      y = move.clientY
    }
    handle.onlostpointercapture = () => { handle.onpointermove = null }
  })
}

export function createChatWindow(section, prepare) {
  const open = section.querySelector('[data-chat-open]')
  const panel = section.querySelector('.chat-panel')
  const expand = panel.querySelector('[data-expand]')
  const close = panel.querySelector('[data-close]')
  const log = panel.querySelector('.chat-log')
  const dialog = document.createElement('dialog')
  dialog.className = 'chat-window'
  dialog.setAttribute('aria-labelledby', 'ai-title')
  const resize = document.createElement('div')
  resize.className = 'chat-resize'
  resize.setAttribute('aria-hidden', 'true')
  const title = panel.querySelector('#ai-title')
  title.tabIndex = -1
  title.autofocus = true
  dialog.append(panel, resize)
  section.append(dialog)
  open.hidden = false
  const box = { width: 460, height: 640, left: innerWidth - 492, top: innerHeight - 672 }
  const refresh = () => position(dialog, box)
  function change(dx, dy, sizing) {
    if (dialog.classList.contains('expanded')) return
    const rect = dialog.getBoundingClientRect()
    box.left = rect.left - 8 - (window.visualViewport?.offsetLeft ?? 0) + (sizing ? 0 : dx)
    box.top = rect.top - 8 - (window.visualViewport?.offsetTop ?? 0) + (sizing ? 0 : dy)
    if (sizing) {
      box.width = rect.width + dx
      box.height = rect.height + dy
    }
    refresh()
  }
  drag(panel.querySelector('.ai-heading'), (x, y) => change(x, y, false))
  drag(resize, (x, y) => change(x, y, true))
  expand.addEventListener('click', () => {
    const full = dialog.classList.toggle('expanded')
    expand.setAttribute('aria-pressed', String(full))
    expand.title = full ? '元のサイズに戻す' : '最大化'
    expand.setAttribute('aria-label', expand.title)
    refresh()
  })

  let listeners
  function hide() {
    listeners?.abort()
    dialog.close()
    open.setAttribute('aria-expanded', 'false')
    try { sessionStorage.removeItem('open-chat') } catch { /* storage is optional */ }
  }
  function show() {
    if (dialog.open) return
    refresh()
    dialog.show()
    open.setAttribute('aria-expanded', 'true')
    try { sessionStorage.setItem('open-chat', location.pathname) } catch { /* storage is optional */ }
    listeners = new AbortController()
    const { signal } = listeners
    window.addEventListener('resize', refresh, { signal })
    window.visualViewport?.addEventListener('resize', refresh, { signal })
    window.visualViewport?.addEventListener('scroll', refresh, { signal })
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !event.isComposing) hide()
    }, { signal })
    if (log) log.scrollTop = log.scrollHeight
    prepare()
  }
  open.addEventListener('click', show)
  close.addEventListener('click', hide)
  section.addEventListener('study-leave', hide)
  let restore = false
  try { restore = sessionStorage.getItem('open-chat') === location.pathname } catch { /* optional */ }
  if (restore || location.hash === '#ai' || section.querySelector('[data-pending]')) show()
}
