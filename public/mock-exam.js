const examForm = document.querySelector('[data-mock-exam]')
const clock = document.querySelector('[data-remaining]')
const deadline = Date.now() + Number(clock.dataset.remaining)
const statusText = examForm.querySelector('[data-save-status]')
let dirty = false
let saving = false
let navigate

function tick() {
  const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
  clock.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
  if (!seconds && !saving) location.replace(examForm.action)
}
setInterval(tick, 1000)
document.addEventListener('visibilitychange', tick)

// Serialize saves and let a navigation submit the latest choices once the write finishes.
examForm.addEventListener('change', async () => {
  dirty = true
  if (saving) return
  saving = true
  statusText.textContent = '保存中…'
  try {
    while (dirty && !navigate) {
      dirty = false
      const data = new FormData(examForm)
      data.set('target', 'save')
      const response = await fetch(examForm.action, { method: 'POST', body: data })
      if (response.status === 409) {
        navigate = null
        location.replace(examForm.action + '?conflict=1')
        return
      }
      const result = await response.json()
      if (!response.ok || !Number.isInteger(result.revision)) throw new Error('Could not save')
      examForm.elements.revision.value = result.revision
    }
    statusText.textContent = '保存しました'
  } catch {
    statusText.textContent = '保存できませんでした。問題を移動すると再度保存します。'
  } finally {
    saving = false
    if (navigate) examForm.requestSubmit(navigate)
  }
})
examForm.addEventListener('submit', event => {
  if (!saving) return
  event.preventDefault()
  navigate = event.submitter
})
