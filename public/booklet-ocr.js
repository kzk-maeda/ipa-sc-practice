// One isolated, same-origin worker per scan. Termination releases the WASM heap.
importScripts('/vendor/ocr/tesseract-core-simd-lstm.js')

self.onmessage = async ({ data: { width, height, gray } }) => {
  try {
    const [core, model] = await Promise.all([
      TesseractCore({ locateFile: name => '/vendor/ocr/' + name, printErr: () => {} }),
      fetch('/vendor/ocr/jpn.traineddata'),
    ])
    if (!model.ok) throw new Error('Missing Japanese language data')
    core.FS.writeFile('jpn.traineddata', new Uint8Array(await model.arrayBuffer()))
    const api = new core.TessBaseAPI()
    if (api.Init(null, 'jpn', 1) !== 0) throw new Error('Failed to initialize Japanese OCR')
    const pixels = core._malloc(gray.length)
    for (let i = 0; i < gray.length; i++) core.setValue(pixels + i, gray[i], 'i8')
    api.SetPageSegMode(6) // A single block containing the question and choices.
    api.SetImage(pixels, width, height, 1, width)
    api.SetSourceResolution(180)
    const text = api.GetUTF8Text().trim()
    self.postMessage(text.replace(/([ぁ-んァ-ヺー一-龠]) +(?=[ぁ-んァ-ヺー一-龠。、])/gu, '$1'))
  } catch {
    self.postMessage('')
  }
}
