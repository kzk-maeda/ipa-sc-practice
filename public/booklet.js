import { getDocument, GlobalWorkerOptions } from '/vendor/pdfjs/pdf.min.mjs'

GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs'

// A study session has one booklet. Keep the loading task as well as its
// result, so rapid navigation cannot issue parallel downloads.
let documentUrl
let loading
let rendered

function loadPdf(url) {
  if (url !== documentUrl || !loading) {
    documentUrl = url
    loading = getDocument({ url, isEvalSupported: false, disableFontFace: true, disableRange: true }).promise
      .catch(error => { loading = undefined; throw error })
  }
  return loading
}

export async function mountBooklet(preview, signal) {
  if (!preview.isConnected) return
  const title = preview.getAttribute('aria-label')
  let canvas = preview.querySelector('canvas')
  const message = preview.querySelector('[role=status]')
  const controls = preview.querySelector('[data-pdf-controls]')
  const previous = controls.querySelector('[data-previous]')
  const next = controls.querySelector('[data-next]')
  const pageLabel = controls.querySelector('[data-page-label]')
  const scan = document.querySelector('[data-scan]')
  const material = document.querySelector('[name=bookletText]')
  const notice = document.querySelector('[data-scan-status]')
  const words = document.querySelector('[data-word-scan]')
  const buttons = [scan, words].filter(Boolean)
  let page = Number(preview.dataset.page)
  let pdf

  if (words) {
    const status = document.querySelector('[data-word-scan-status]')
    words.addEventListener('click', async () => {
      words.disabled = true
      status.textContent = '読み取り中… 初回は約6 MBのデータを取得します。'
      try {
        const pixels = canvas
        const { readQuestion } = await import('/booklet-scan.js')
        const text = await readQuestion(pixels, Number(words.dataset.index), Number(words.dataset.count))
        words.form.dispatchEvent(new CustomEvent('words-scanned', { detail: text }))
      } catch {
        status.textContent = '読み取れませんでした。手入力してください。'
      } finally {
        words.disabled = false
      }
    })
  }

  async function render() {
    previous.disabled = next.disabled = true
    for (const button of buttons) button.hidden = true
    message.textContent = `${title}を読み込み中…`
    try {
      if (rendered?.pdf === pdf && rendered.page === page) {
        canvas.replaceWith(rendered.canvas)
        canvas = rendered.canvas
      } else {
        const source = await pdf.getPage(page)
        if (!preview.isConnected) return
        const viewport = source.getViewport({ scale: 2.3 })
        const nextCanvas = document.createElement('canvas')
        nextCanvas.setAttribute('role', 'img')
        nextCanvas.width = viewport.width
        nextCanvas.height = viewport.height
        await source.render({ canvas: nextCanvas, viewport }).promise
        if (!preview.isConnected) return
        canvas.replaceWith(nextCanvas)
        canvas = nextCanvas
        rendered = { pdf, page, canvas }
      }
      canvas.hidden = false
      canvas.setAttribute('aria-label', `${title} PDFの${page}ページ目`)
      pageLabel.textContent = `${page} / ${pdf.numPages}ページ`
      message.textContent = ''
      previous.disabled = page <= 1
      next.disabled = page >= pdf.numPages
      for (const button of buttons) button.hidden = page !== Number(preview.dataset.page)
    } catch {
      message.textContent = '表示できませんでした。「IPAの原本を開く」から確認できます。'
    }
  }

  let rendering
  previous.addEventListener('click', () => { page--; rendering = render() })
  next.addEventListener('click', () => { page++; rendering = render() })
  if (scan) {
    function validate() {
      const tooLong = material.value.length > material.maxLength
      const missing = !material.value.trim()
      scan.disabled = !missing
      notice.textContent = tooLong ? `${material.maxLength}字以内にしてください` : missing ? '入力してください' : '入力済み・内容を確認'
      material.setCustomValidity(tooLong || missing ? notice.textContent : '')
    }
    if (material.value && !material.readOnly) validate()
    material.addEventListener('input', validate, { signal })
    scan.addEventListener('click', async () => {
      scan.disabled = true
      material.readOnly = true
      notice.textContent = '読み取り中…（初回は約6 MB）'
      try {
        const pixels = canvas
        const { readQuestion } = await import('/booklet-scan.js')
        material.value = await readQuestion(pixels, Number(scan.dataset.index), Number(scan.dataset.count))
        material.readOnly = false
        material.dispatchEvent(new Event('input'))
        if (!material.validity.valid) material.closest('details').open = true
      } catch {
        notice.textContent = '読めませんでした。手入力してください。'
        material.closest('details').open = true
      } finally {
        material.readOnly = false
        scan.disabled = !!material.value.trim()
      }
    }, { signal })
  }
  // A section link can be used before the first page finishes rendering.
  // Queue changes on this reader so rapid clicks never race canvas replacement.
  let failed = false
  for (const link of document.querySelectorAll('[data-open-page]')) {
    link.addEventListener('click', event => {
      if (failed || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      const destination = Number(link.dataset.openPage)
      preview.scrollIntoView({ block: 'start' })
      preview.querySelector('.booklet-sheet').scrollTop = 0
      if (!pdf) page = destination
      else {
        rendering = rendering.then(() => {
          page = destination
          return render()
        })
      }
    }, { signal })
  }
  try {
    pdf = await loadPdf(preview.dataset.booklet)
    if (!preview.isConnected) return
    controls.hidden = false
    rendering = render()
    await rendering
    return async () => {
      await rendering
      if (signal?.aborted) throw new Error('Question changed')
      // A reader may have browsed to another page before opening the chat.
      if (page !== Number(preview.dataset.page)) {
        page = Number(preview.dataset.page)
        await render()
      }
      if (signal?.aborted || scan.hidden || scan.disabled) throw new Error('Page unavailable')
      scan.click()
    }
  } catch {
    failed = true
    message.textContent = '表示できませんでした。「IPAの原本を開く」から確認できます。'
  }
}

// The afternoon reader is a standalone page without session navigation.
const reader = document.querySelector('[data-booklet]')
if (reader && !reader.closest('[data-study]')) void mountBooklet(reader)
