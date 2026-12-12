import { renderAnswer } from '/vendor/markdown.js'
import { questionMicros, usd } from '/vendor/pricing.js'

const form = document.querySelector('[data-ai-form]')
if (form) {
  const fieldset = form.querySelector('fieldset')
  const requestId = form.querySelector('[name=clientRequestId]')
  const textarea = form.querySelector('[name=question]')
  const status = document.querySelector('.ai-status')
  const turns = document.querySelector('[data-ai-turns]')
  const clear = document.querySelector('[data-ai-clear]')
  const clearButton = clear.querySelector('button')
  const panel = form.querySelector('.ai-costs')
  const nextCost = panel.querySelector('[data-next-cost]')
  let costs = JSON.parse(panel.dataset.aiCosts || 'null')
  let lastSubmission

  function previewCost(text) {
    nextCost.textContent = usd(costs ? questionMicros(costs.quote, text) : undefined)
  }

  textarea.addEventListener('input', () => previewCost(textarea.value))
  for (const preset of form.querySelectorAll('[data-question]')) {
    preset.addEventListener('focus', () => previewCost(preset.dataset.question))
    preset.addEventListener('blur', () => previewCost(textarea.value))
  }

  function startTurn(text) {
    const entry = document.createElement('li')
    entry.className = 'ai-turn'
    const question = document.createElement('p')
    const label = document.createElement('b')
    label.textContent = 'あなた'
    question.append(label, ` ${text}`)
    const answer = document.createElement('div')
    answer.className = 'ai-answer'
    entry.append(question, answer)
    turns.append(entry)
    return { entry, answer }
  }

  function updateAnswer(answer, markdown) {
    // Keep the column being read visible as more of the answer arrives.
    const offsets = Array.from(answer.querySelectorAll('.ai-table'), table => table.scrollLeft)
    answer.innerHTML = renderAnswer(markdown)
    answer.querySelectorAll('.ai-table').forEach((table, index) => {
      if (offsets[index]) table.scrollLeft = offsets[index]
    })
  }

  async function readReply(response, answer) {
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let markdown = ''
    let frame = 0
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) throw new Error('AIの通信が中断されました。もう一度お試しください。')
        buffer += decoder.decode(value, { stream: true })
        let boundary
        while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
          const lines = buffer.slice(0, boundary.index).split(/\r?\n/)
          buffer = buffer.slice(boundary.index + boundary[0].length)
          const event = lines.find(line => line.startsWith('event:'))?.slice(6).trim()
          const data = lines.find(line => line.startsWith('data:'))?.slice(5)
          if (!event || !data) continue
          const reply = JSON.parse(data)
          if (event === 'delta') {
            // Markdown delimiters and table rows can span multiple stream events.
            markdown += reply.text
            if (!frame) frame = requestAnimationFrame(() => {
              updateAnswer(answer, markdown)
              frame = 0
            })
          }
          if (event === 'done') return reply
          if (event === 'error') throw Object.assign(new Error(reply.error), { code: reply.code })
        }
      }
    } finally {
      cancelAnimationFrame(frame)
      await reader.cancel().catch(() => {})
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (fieldset.disabled) return
    const payload = new FormData(form)
    if (event.submitter?.name) payload.set(event.submitter.name, event.submitter.value)
    const draft = textarea.value
    const submission = event.submitter?.dataset.question ?? draft.trim()
    if (lastSubmission !== undefined && submission !== lastSubmission) requestId.value = crypto.randomUUID()
    lastSubmission = submission
    payload.set('clientRequestId', requestId.value)
    const { entry, answer } = startTurn(submission)
    if (!payload.has('prompt')) textarea.value = ''
    fieldset.disabled = true
    previewCost(submission)
    clearButton.disabled = true
    status.textContent = 'AIが回答しています…'
    try {
      const response = await fetch(form.action, {
        method: 'POST', headers: { Accept: 'text/event-stream, application/json' }, body: payload,
      })
      if (!response.ok) {
        const error = await response.json().catch(() => ({}))
        throw Object.assign(new Error(error.error || 'AIに質問できませんでした。'), { code: error.code })
      }
      const reply = await readReply(response, answer)
      updateAnswer(answer, reply.answer)
      costs = reply.costs
      panel.querySelector('[data-month-cost]').textContent = usd(costs?.monthly?.total)
      panel.querySelector('[data-forecast-cost]').textContent = usd(costs?.monthly?.forecast)
      while (turns.children.length > Number(turns.dataset.aiTurns)) turns.firstElementChild.remove()
      clear.hidden = false
      requestId.value = crypto.randomUUID()
      status.textContent = reply.incomplete ? '回答が出力上限に達しました。' : '回答が届きました。'
    } catch (error) {
      entry.remove()
      textarea.value = draft
      if (['provider', 'gone', 'conflict'].includes(error.code)) requestId.value = crypto.randomUUID()
      status.textContent = error.message || 'AIに質問できませんでした。'
    } finally {
      previewCost(textarea.value)
      clearButton.disabled = false
      fieldset.disabled = false
    }
  })
}
