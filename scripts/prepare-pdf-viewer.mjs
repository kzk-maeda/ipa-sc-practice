import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

const source = new URL('../node_modules/pdfjs-dist/', import.meta.url)
const destination = new URL('../public/vendor/pdfjs/', import.meta.url)
mkdirSync(destination, { recursive: true })
for (const path of ['legacy/build/pdf.min.mjs', 'legacy/build/pdf.worker.min.mjs', 'LICENSE']) {
  const input = new URL(path, source)
  const output = new URL(path.split('/').at(-1), destination)
  const current = statSync(output, { throwIfNoEntry: false })
  const latest = statSync(input)
  if (!current || current.size !== latest.size || current.mtimeMs < latest.mtimeMs) copyFileSync(input, output)
}

// Serve the Japanese model locally. No CDN requests or external OCR service.
const ocr = new URL('../public/vendor/ocr/', import.meta.url)
mkdirSync(ocr, { recursive: true })
for (const path of ['tesseract-core-simd-lstm.js', 'tesseract-core-simd-lstm.wasm', 'LICENSE']) {
  copyFileSync(new URL('../node_modules/tesseract.js-core/' + path, import.meta.url), new URL(path, ocr))
}
const model = new URL('../node_modules/@tesseract.js-data/jpn/4.0.0_best_int/jpn.traineddata.gz', import.meta.url)
writeFileSync(new URL('jpn.traineddata', ocr), gunzipSync(readFileSync(model)))
