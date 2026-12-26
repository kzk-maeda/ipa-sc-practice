import { getDocument, GlobalWorkerOptions } from '/vendor/pdfjs/pdf.min.mjs'

GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs'

const preview = document.querySelector('[data-booklet]')
if (preview) {
  const title = preview.getAttribute('aria-label')
  const canvas = preview.querySelector('canvas')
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
  let recognized
  let page = Number(preview.dataset.page)
  let pdf

  async function render() {
    previous.disabled = next.disabled = true
    for (const button of buttons) button.hidden = true
    message.textContent = `${title}を読み込み中…`
    try {
      const source = await pdf.getPage(page)
      const viewport = source.getViewport({ scale: 2.3 })
      canvas.width = viewport.width
      canvas.height = viewport.height
      await source.render({ canvas, viewport }).promise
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

  previous.addEventListener('click', () => { page--; void render() })
  next.addEventListener('click', () => { page++; void render() })
  if (scan) {
    material.addEventListener('input', () => {
      scan.disabled = !!material.value.trim()
      material.setCustomValidity(material.value.length > material.maxLength ? `${material.maxLength}字以内にしてください。` : '')
    })
  }
  for (const button of buttons) {
    button.addEventListener('click', async () => {
      const status = button === scan ? notice : document.querySelector('[data-word-scan-status]')
      for (const b of buttons) b.disabled = true
      if (button === scan) material.readOnly = true
      status.textContent = '読み取り中… 初回は約6 MBのデータを取得します。'
      try {
        if (!recognized) {
          const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
          const { readQuestion } = await import('/booklet-scan.js')
          recognized = await readQuestion(pixels, Number(button.dataset.index), Number(button.dataset.count))
        }
        if (button === scan) {
          material.value = recognized
          material.dispatchEvent(new Event('input'))
          notice.textContent = `問番号と内容を確認してください（${material.maxLength}字まで）。`
        } else {
          words.form.dispatchEvent(new CustomEvent('words-scanned', { detail: recognized }))
        }
      } catch {
        status.textContent = '読み取れませんでした。手入力してください。'
      } finally {
        if (scan) {
          material.readOnly = false
          scan.disabled = !!material.value.trim()
        }
        if (words) words.disabled = false
      }
    })
  }
  try {
    pdf = await getDocument({ url: preview.dataset.booklet, isEvalSupported: false, disableFontFace: true, disableRange: true }).promise
    controls.hidden = false
    await render()
  } catch {
    message.textContent = '表示できませんでした。「IPAの原本を開く」から確認できます。'
  }
}
