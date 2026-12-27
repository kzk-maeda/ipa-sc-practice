// IPA scans place each question number in the left margin. Locate the aligned
// labels, rejecting pages where their count differs from the checked manifest.
export function questionBounds({ width, height, data }, index, count) {
  const left = []
  for (let y = 0; y < height; y++) {
    let first = width, ink = 0
    for (let x = Math.round(width * .05); x < width * .2; x++) {
      if (data[(y * width + x) * 4] >= 130) continue
      if (!ink) first = x
      if (++ink === 3) break
    }
    left.push(ink < 3 ? width : first)
  }
  // Estimate the left margin from the first label, allowing for scan offsets.
  const start = left.findIndex((x, y) => y >= height * .05 && y < height * .45 &&
    x < width * .16 && left.slice(y, y + 5).every(position => position < width * .16))
  if (start < 0) return null
  const limit = left.slice(start, start + 10).sort((a, b) => a - b)[4] + width * .012
  const bands = []
  for (let y = start; y < height * .93; y++) {
    if (left[y] >= limit) continue
    if (!bands.length || y - bands.at(-1).last > height * .006) bands.push({ top: y, rows: 0 })
    const band = bands.at(-1)
    band.last = y
    band.rows++
  }
  const labels = bands.filter(band => band.rows >= height * .005 && band.rows <= height * .016)
  if (labels.length !== count || !labels[index]) return null
  const pad = Math.round(height * .012)
  return {
    top: labels[index].top - pad,
    bottom: labels[index + 1] ? labels[index + 1].top - pad : Math.round(height * .93),
  }
}

// The word picker and the chat can request the same question concurrently.
// The same sheet can contain multiple questions. Retain no detached canvases.
const scans = new WeakMap()

export function readQuestion(canvas, index, count) {
  const previous = scans.get(canvas)
  if (previous?.index === index && previous.count === count) return previous.pending
  const image = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
  const pending = recognize(image, index, count)
  scans.set(canvas, { index, count, pending })
  pending.catch(() => {
    if (scans.get(canvas)?.pending === pending) scans.delete(canvas)
  })
  return pending
}

async function recognize(image, index, count) {
  const region = questionBounds(image, index, count)
  if (!region) throw new Error('Unrecognized booklet layout')
  const { width, data } = image
  const height = region.bottom - region.top
  const gray = new Uint8Array(width * height)
  for (let i = 0; i < gray.length; i++) gray[i] = data[(region.top * width + i) * 4]
  const worker = new Worker('/booklet-ocr.js')
  let timeout
  try {
    return await new Promise((resolve, reject) => {
      timeout = setTimeout(() => reject(new Error('OCR timeout')), 45_000)
      worker.onmessage = ({ data }) => data ? resolve(data) : reject(new Error('No text'))
      worker.onerror = reject
      worker.postMessage({ width, height, gray }, [gray.buffer])
    })
  } finally {
    clearTimeout(timeout)
    worker.terminate()
  }
}
