import assert from 'node:assert/strict'
import test from 'node:test'
import { questionBounds } from '../public/booklet-scan.js'

test('select only the requested scan region when question labels match the page manifest', () => {
  const width = 700, height = 1000
  const data = new Uint8ClampedArray(width * height * 4).fill(255)
  const image = { width, height, data }
  assert.equal(questionBounds(image, 0, 1), null)
  for (const top of [100, 450, 730]) {
    for (let y = top; y < top + 11; y++) data.fill(0, (y * width + 75) * 4, (y * width + 87) * 4)
    for (let y = top + 30; y < top + 45; y++) data.fill(0, (y * width + 110) * 4, (y * width + 610) * 4)
  }
  const middle = questionBounds(image, 1, 3)
  assert.ok(middle.top > 145 && middle.top < 450)
  assert.ok(middle.bottom > 495 && middle.bottom < 730)
  assert.equal(questionBounds(image, 1, 2), null)
  assert.equal(questionBounds(image, 3, 3), null)
})
