import { mountReview } from './review.js'
import { mountChat } from './ai.js'

const study = document.querySelector('[data-study]')
const session = study.dataset.study
const prefix = '/sessions/' + session + '/items/'
const choices = new Map()
const chats = new Map()
let bindings
let reader
let navigation
let grading

function mount() {
  const section = study.querySelector('#ai')
  const saved = chats.get(study.dataset.position)
  if (section && saved) section.replaceWith(saved)
  const preview = study.querySelector('[data-booklet]')
  bindings = new AbortController()
  const { signal } = bindings
  reader = preview && import('/booklet.js').then(module => module.mountBooklet(preview, signal))
  // Restoring an open chat can start OCR synchronously, after this question's reader is set.
  if (section && !saved) mountChat(section)
  mountReview(study.querySelector('[data-review-form]'))

  const form = study.querySelector('[data-answer-form]')
  const draft = choices.get(study.dataset.position)
  if (form && draft) {
    form.elements.choice.value = draft.choice
    form.elements.confidence.value = draft.confidence
  }
}

study.addEventListener('chat-open', async event => {
  // Preserve the live stream, draft and local OCR edits separately per question.
  const section = event.target
  chats.set(study.dataset.position, section)
  const material = section.querySelector('[name=bookletText]')
  if (!material || material.value.trim() || material.readOnly) return
  const notice = section.querySelector('[data-scan-status]')
  notice.textContent = '冊子を準備中…'
  material.readOnly = true
  try {
    const scan = await reader
    if (!scan || !section.isConnected) throw new Error('No booklet')
    await scan()
  } catch {
    material.readOnly = false
    notice.textContent = '読めませんでした。手入力してください。'
    material.closest('details').open = true
  }
})

function isQuestion(url) {
  return session && url.origin === location.origin && url.pathname.startsWith(prefix) &&
    /^[1-9]\d*$/.test(url.pathname.slice(prefix.length))
}

async function navigate(url, action, form) {
  navigation?.abort()
  const controller = new AbortController()
  navigation = controller
  study.setAttribute('aria-busy', 'true')
  const active = study.querySelector('[data-answer-form]')
  if (active) choices.set(study.dataset.position, {
    choice: active.elements.choice.value, confidence: active.elements.confidence.value,
  })

  try {
    if (form) {
      // Commit only once. Both an uncertain response and a stale answer are
      // reconciled by reading the canonical question, never replaying a POST.
      const response = await fetch(form.action, {
        method: 'POST', headers: { Accept: 'application/json' }, body: new FormData(form),
        signal: AbortSignal.timeout(30_000),
      })
      if (!response.ok && response.status !== 409) throw new Error('Grading failed')
      choices.delete(study.dataset.position)
    }
    if (controller.signal.aborted) return
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok || response.redirected) throw new Error('Question unavailable')
    // Parse only our same-origin SSR response in an inert template. In particular,
    // do not start another PDF request via the noscript fallback.
    const template = document.createElement('template')
    template.innerHTML = await response.text()
    const next = template.content.querySelector('[data-study]')
    if (next?.dataset.study !== session || next.dataset.position !== url.pathname.slice(prefix.length)) {
      throw new Error('Unexpected question')
    }
    if (controller.signal.aborted) return
    next.querySelectorAll('script, noscript').forEach(node => node.remove())
    if (action === 'push') history.pushState(null, '', url)
    if (action === 'replace') history.replaceState(null, '', url)
    document.title = template.content.querySelector('title').textContent
    bindings.abort()
    study.querySelector('#ai')?.dispatchEvent(new Event('study-leave'))
    study.className = next.className
    study.dataset.position = next.dataset.position
    study.replaceChildren(...next.childNodes)
    mount()
    const target = (url.hash === '#result' && study.querySelector('#result')) ||
      study.querySelector('[data-booklet]') || study.querySelector('.question')
    target.tabIndex = -1
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: url.hash === '#result' ? 'nearest' : 'start' })
  } catch {
    if (controller.signal.aborted) return
    if (form) {
      const message = document.createElement('p')
      message.setAttribute('role', 'alert')
      message.textContent = '採点結果を確認できませんでした。'
      const link = document.createElement('a')
      link.href = url
      link.textContent = '回答状況を確認する'
      message.append(link)
      form.append(message)
    } else if (action === 'push') location.assign(url)
    else location.reload()
  } finally {
    if (navigation === controller) study.removeAttribute('aria-busy')
  }
}

study.addEventListener('click', event => {
  const link = event.target.closest('.question-grid a, .result-actions > a, .source-links a')
  if (!link || link.target || event.defaultPrevented || event.button !== 0 ||
      event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return
  const url = new URL(link.href)
  if (!isQuestion(url)) return
  event.preventDefault()
  if (grading) return
  if (!link.closest('.source-links') && new URL(location.href).searchParams.get('booklet') === '1') {
    url.searchParams.set('booklet', '1')
  }
  void navigate(url, 'push')
})

study.addEventListener('submit', event => {
  const form = event.target
  if (!session || !form.matches('[data-answer-form]')) return
  event.preventDefault()
  if (grading) return
  const url = new URL(location.href)
  url.hash = 'result'
  form.querySelector('button').disabled = true
  grading = navigate(url, 'replace', form).finally(() => {
    grading = undefined
    form.querySelector('button').disabled = false
  })
})

window.addEventListener('popstate', async () => {
  const url = new URL(location.href)
  if (!isQuestion(url)) return
  if (grading) {
    navigation.abort()
    await grading
    if (location.href !== url.href) return
  }
  void navigate(url, 'pop')
})

mount()
