import { mountReview } from './review.js'

const study = document.querySelector('[data-study]')
const session = study.dataset.study
const prefix = '/sessions/' + session + '/items/'
const choices = new Map()
let navigation
let grading

function mount() {
  const preview = study.querySelector('[data-booklet]')
  if (preview) void import('./booklet.js').then(module => module.mountBooklet(preview))
  const section = study.querySelector('#ai')
  if (section) void import('./ai.js').then(module => module.mountChat(section))
  mountReview(study.querySelector('[data-review-form]'))

  const form = study.querySelector('[data-answer-form]')
  const draft = choices.get(study.dataset.position)
  if (form && draft) {
    form.elements.choice.value = draft.choice
    form.elements.confidence.value = draft.confidence
  }
}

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
