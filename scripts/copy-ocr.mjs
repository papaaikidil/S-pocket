// Menyalin mesin OCR (tesseract.js) dan data bahasa Indonesia dari node_modules ke public/ocr,
// supaya dilayani dari situs sendiri: tidak bergantung CDN dan bisa dipakai offline. Dijalankan otomatis sebelum dev/build.
import { cpSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const out = join('public', 'ocr')
mkdirSync(join(out, 'lang'), { recursive: true })
const files = [
  ['node_modules/tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'],
  ['node_modules/@tesseract.js-data/ind/4.0.0_best_int/ind.traineddata.gz', 'lang/ind.traineddata.gz'],
]
for (const [from, to] of files) {
  if (!existsSync(from)) throw new Error(`Berkas OCR tidak ditemukan: ${from}. Jalankan npm install.`)
  cpSync(from, join(out, to))
}
console.log(`OCR: ${files.length} berkas disalin ke ${out}`)
