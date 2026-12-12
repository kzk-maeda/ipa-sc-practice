const reviewForm = document.querySelector('[data-review-form]')
if (reviewForm) {
  const button = reviewForm.querySelector('button')
  const nextMark = reviewForm.querySelector('[name=marked]')
  const status = reviewForm.querySelector('[role=status]')

  // A normal form navigation would cancel any in-flight AI response.
  reviewForm.addEventListener('submit', async event => {
    event.preventDefault()
    if (button.disabled) return
    button.disabled = true
    status.textContent = ''
    try {
      const response = await fetch(reviewForm.action, {
        method: 'POST', headers: { Accept: 'application/json' }, body: new FormData(reviewForm),
      })
      const { marked } = await response.json()
      if (!response.ok || typeof marked !== 'boolean') throw new Error('Review update failed')
      nextMark.value = marked ? '0' : '1'
      button.textContent = marked ? '要復習を解除' : '要復習にする'
    } catch {
      status.textContent = '要復習の設定を保存できませんでした。もう一度お試しください。'
    } finally {
      button.disabled = false
    }
  })
}
