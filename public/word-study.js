const deck = document.querySelector('[data-word-deck]')
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
let saving = false

function enableCard() {
  const card = deck.querySelector('.word-card')
  if (!card) return
  const stage = card.parentElement
  const form = deck.querySelector('[data-word-review]')
  const stamp = stage.querySelector('.word-stamp')
  const error = form.querySelector('[data-word-error]')
  let gesture
  let suppressClick = false
  let turning = false
  let showBack = card.open

  const button = rating => form.querySelector('button[value="' + rating + '"]')
  function indicate(rating) {
    if (!rating) {
      delete stage.dataset.rating
      return
    }
    stage.dataset.rating = rating
    stamp.textContent = button(rating).querySelector('span').textContent
  }

  function reset() {
    gesture = null
    delete stage.dataset.dragging
    indicate(null)
    card.style.transform = ''
    card.style.opacity = ''
  }

  // Keep the native summary and keyboard behavior when scripts are unavailable.
  card.addEventListener('click', async event => {
    if (event.target.closest('a, button')) return
    event.preventDefault()
    if (saving || (suppressClick && event.detail !== 0)) return
    // A second tap can arrive before the first animation has finished.
    // Keep the requested face independently from the face currently visible.
    showBack = !showBack
    if (turning) return
    const edge = 'perspective(900px) rotateY(88deg)'
    const otherEdge = 'perspective(900px) rotateY(-88deg)'
    turning = true
    try {
      while (card.isConnected && card.open !== showBack) {
        if (reducedMotion() || !card.animate) {
          card.open = showBack
          break
        }
        const [out, into] = card.open ? [otherEdge, edge] : [edge, otherEdge]
        await card.animate([{ transform: 'none' }, { transform: out }], { duration: 110, easing: 'ease-in' }).finished
        card.open = showBack
        await card.animate([{ transform: into }, { transform: 'none' }], { duration: 130, easing: 'ease-out' }).finished
      }
    } finally {
      turning = false
    }
  })

  function cancel() {
    if (!gesture) return
    suppressClick = true
    reset()
  }
  card.addEventListener('pointerdown', event => {
    if (!event.isPrimary || gesture) return cancel()
    if (saving || event.button !== 0 || event.target.closest('a, button')) return
    suppressClick = false
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY,
      threshold: Math.max(60, Math.min(108, card.clientWidth * .22)) }
    if (event.isTrusted) event.target.setPointerCapture(event.pointerId)
  })
  card.addEventListener('pointermove', event => {
    if (event.pointerId !== gesture?.id) return
    const dx = event.clientX - gesture.x
    const dy = event.clientY - gesture.y
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 10 && !suppressClick) return
    suppressClick = true
    // A gesture that starts vertically belongs to the scroll view.
    if (Math.abs(dy) >= Math.abs(dx) && !stage.hasAttribute('data-dragging')) return cancel()
    stage.dataset.dragging = ''
    const distance = Math.min(1, Math.abs(dx) / gesture.threshold)
    if (!reducedMotion()) card.style.transform = 'translateX(' + dx + 'px) rotate(' + Math.sign(dx) * distance * 5 + 'deg)'
    indicate(distance === 1 && Math.abs(dx) > Math.abs(dy) * 1.5 ? (dx > 0 ? 3 : 1) : null)
  })
  card.addEventListener('pointercancel', cancel)
  card.addEventListener('lostpointercapture', cancel)
  card.addEventListener('pointerup', event => {
    if (event.pointerId !== gesture?.id) return
    const dx = event.clientX - gesture.x
    const dy = event.clientY - gesture.y
    const swipe = Math.abs(dx) >= gesture.threshold && Math.abs(dx) > Math.abs(dy) * 1.5
    if (swipe || Math.abs(dx) >= 10 || Math.abs(dy) >= 10) suppressClick = true
    gesture = null
    if (swipe) form.requestSubmit(button(dx > 0 ? 3 : 1))
    else reset()
  })

  // A swipe and a button share the same revision and idempotent event ID.
  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (saving || !event.submitter) return
    saving = true
    error.hidden = true
    deck.setAttribute('aria-busy', 'true')
    const rating = event.submitter.value
    const data = new FormData(form)
    data.set('rating', rating)
    gesture = null
    delete stage.dataset.dragging
    if (rating === '1' || rating === '3') {
      indicate(rating)
      if (!reducedMotion()) {
        card.style.transform = 'translateX(' + (rating === '1' ? '-105%' : '105%') + ')'
        card.style.opacity = '0'
      }
    }
    try {
      const response = await fetch(form.action, { method: 'POST', body: data })
      if (!response.ok) throw new Error()
      const doc = new DOMParser().parseFromString(await response.text(), 'text/html')
      const next = doc.querySelector('[data-word-deck]')
      if (!next?.querySelector('[role=status]')) throw new Error()
      deck.replaceChildren(...next.childNodes)
      enableCard()
      const target = deck.querySelector('summary, h2')
      target.focus({ preventScroll: true })
      const headerBottom = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0
      if (deck.getBoundingClientRect().top < headerBottom) deck.scrollIntoView({ block: 'start' })
    } catch {
      reset()
      error.textContent = '評価を確認できませんでした。もう一度同じ評価を選ぶか、画面を再読み込みしてください。'
      error.hidden = false
    } finally {
      saving = false
      deck.removeAttribute('aria-busy')
    }
  })

  card.dataset.swipe = ''
  deck.querySelector('.word-swipe-hint').hidden = false
}

if (window.PointerEvent && HTMLFormElement.prototype.requestSubmit) enableCard()
