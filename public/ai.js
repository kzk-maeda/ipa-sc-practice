import { createChatWindow } from './chat-window.js'
import { renderAnswer } from '/vendor/markdown.js'
import { questionMicros, usd } from '/vendor/pricing.js'

export function mountChat(section) {
  if (!section.isConnected) return
  createChatWindow(section, () => section.dispatchEvent(new Event('chat-open', { bubbles: true })))
  const form = section.querySelector('[data-ai-form]')
  if (!form) return
  const fieldset = form.querySelector('fieldset')
  const requestId = form.querySelector('[name=clientRequestId]')
  const textarea = form.querySelector('[name=question]')
  const booklet = form.querySelector('[name=bookletText]')
  const status = section.querySelector('.ai-status')
  const turns = section.querySelector('[data-ai-turns]')
  const clear = section.querySelector('[data-ai-clear]')
  const clearButton = clear.querySelector('button')
  const log = section.querySelector('.chat-log')
  const panel = section.querySelector('.ai-costs')
  const nextCost = panel.querySelector('[data-next-cost]')
  let costs = JSON.parse(panel.dataset.aiCosts || 'null')
  let lastSubmission

  function previewCost(text) {
    nextCost.textContent = usd(costs ? questionMicros(costs.quote, text, booklet?.value) : undefined)
  }

  textarea.addEventListener('input', () => previewCost(textarea.value))
  booklet?.addEventListener('input', () => previewCost(textarea.value))
  for (const preset of form.querySelectorAll('[data-question]')) {
    preset.addEventListener('focus', () => previewCost(preset.dataset.question))
    preset.addEventListener('blur', () => previewCost(textarea.value))
  }

  function scrollDown() {
    log.scrollTop = log.scrollHeight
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
    scrollDown()
    return { entry, answer }
  }

  function updateAnswer(answer, markdown, web, plan) {
    // Keep the column being read visible as more of the answer arrives.
    const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 48
    const offsets = Array.from(answer.querySelectorAll('.ai-table'), table => table.scrollLeft)
    answer.innerHTML = renderAnswer(markdown, web, plan)
    answer.querySelectorAll('.ai-table').forEach((table, index) => {
      if (offsets[index]) table.scrollLeft = offsets[index]
    })
    if (atEnd) scrollDown()
  }

  function showReply(answer, reply) {
    updateAnswer(answer, reply.answer, reply.web, reply.plan)
    if (reply.model && !reply.plan?.fallback) {
      const note = document.createElement('small')
      note.textContent = `回答モデル　${reply.model}`
      answer.after(note)
    }
    costs = reply.costs
    panel.querySelector('[data-month-cost]').textContent = usd(costs?.monthly?.total)
    panel.querySelector('[data-forecast-cost]').textContent = usd(costs?.monthly?.forecast)
  }

  // Reconnect by reading the saved request. Never POST a second question automatically.
  async function savedReply(id) {
    for (;;) {
      const reply = await fetch(`${form.action}/${id}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(30_000) })
        .then(response => response.ok ? response.json() : null).catch(() => null)
      if (!reply) throw new Error('回答を確認できませんでした。ページを開き直してください。')
      if (reply.state === 'complete') return reply
      if (reply.state !== 'pending') throw Object.assign(new Error('回答を取得できませんでした。'), { code: 'gone' })
      await new Promise(resolve => setTimeout(resolve, 2500))
    }
  }

  const pending = turns.querySelectorAll('[data-pending]')
  if (pending.length) {
    fieldset.disabled = clearButton.disabled = true
    Promise.all(Array.from(pending, async entry => {
      const answer = entry.querySelector('.ai-answer')
      try {
        showReply(answer, await savedReply(entry.dataset.pending))
      } catch (error) {
        answer.textContent = error.message
        if (error.code === 'gone' && entry === turns.lastElementChild && !textarea.value) {
          textarea.value = entry.querySelector('p span').textContent
        }
      }
    })).finally(() => {
      previewCost(textarea.value)
      fieldset.disabled = clearButton.disabled = false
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

  async function sendQuestion(payload, answer) {
    const response = await fetch(form.action, {
      method: 'POST', headers: { Accept: 'text/event-stream, application/json' }, body: payload, keepalive: true,
    })
    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      if (error.code === 'pending') return savedReply(requestId.value)
      throw Object.assign(new Error(error.error || 'AIに質問できませんでした。'), { code: error.code })
    }
    return readReply(response, answer).catch(error => {
      if (typeof error.code === 'string') throw error
      status.textContent = '保存された回答を確認しています…'
      return savedReply(requestId.value)
    })
  }

  clear.addEventListener('submit', async event => {
    event.preventDefault()
    if (fieldset.disabled || !confirm('この問題の会話を削除しますか？')) return
    fieldset.disabled = clearButton.disabled = true
    try {
      const response = await fetch(clear.action, { method: 'POST', headers: { Accept: 'application/json' } })
      if (!response.ok || !(await response.json()).deleted) throw new Error('Delete failed')
      turns.replaceChildren()
      clear.hidden = true
      requestId.value = crypto.randomUUID()
      status.textContent = '会話を削除しました。'
    } catch {
      status.textContent = '会話を削除できませんでした。'
    } finally {
      fieldset.disabled = clearButton.disabled = false
      scrollDown()
    }
  })

  textarea.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229 ||
        !matchMedia('(pointer: fine)').matches) return
    event.preventDefault()
    form.requestSubmit()
  })
  booklet?.addEventListener('invalid', () => { booklet.closest('details').open = true })
  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (fieldset.disabled) return
    const review = event.submitter?.dataset.reviewPrompt
    if (!review && booklet?.readOnly) {
      status.textContent = '問題文の読み取りが終わってから送信してください。'
      scrollDown()
      return
    }
    if (!review && booklet && !booklet.reportValidity()) return
    const payload = new FormData(form)
    if (event.submitter?.name) payload.set(event.submitter.name, event.submitter.value)
    const draft = textarea.value
    if (review) payload.delete('bookletText')
    const submission = review ? draft.trim() || review : event.submitter?.dataset.question ?? draft.trim()
    const identity = JSON.stringify([submission, review ? null : booklet?.value.trim(), !!review])
    if (lastSubmission !== undefined && identity !== lastSubmission) requestId.value = crypto.randomUUID()
    lastSubmission = identity
    payload.set('clientRequestId', requestId.value)
    const { entry, answer } = startTurn(submission)
    if (review || !payload.has('prompt')) textarea.value = ''
    fieldset.disabled = true
    previewCost(submission)
    clearButton.disabled = true
    status.textContent = review ? '学習記録と教材を確認しています…' : 'AIが回答しています…'
    scrollDown()
    try {
      const reply = await sendQuestion(payload, answer)
      showReply(answer, reply)
      while (turns.children.length > Number(turns.dataset.aiTurns)) turns.firstElementChild.remove()
      clear.hidden = false
      requestId.value = crypto.randomUUID()
      status.textContent = reply.incomplete ? '回答が出力上限に達しました。' : '回答が届きました。'
    } catch (error) {
      entry.remove()
      textarea.value = draft
      if (['provider', 'gone', 'conflict'].includes(error.code)) requestId.value = crypto.randomUUID()
      status.textContent = error.message || 'AIに質問できませんでした。'
      scrollDown()
    } finally {
      previewCost(textarea.value)
      clearButton.disabled = false
      fieldset.disabled = false
    }
  })
}
