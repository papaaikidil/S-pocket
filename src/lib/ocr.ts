import { parseReceipt, type ReceiptGuess } from './receipt'

export type OcrStage = 'prepare' | 'load' | 'read'
export interface OcrProgress { stage: OcrStage; percent: number }

const MAX_SIDE = 2800

/** Foto -> kanvas abu-abu dengan kontras diregangkan, supaya teks tipis struk termal lebih terbaca. */
async function preprocess(file: File): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bmp.width * scale))
  canvas.height = Math.max(1, Math.round(bmp.height * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Peramban tidak mendukung pemrosesan gambar.')
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const d = img.data
  const hist = new Array<number>(256).fill(0)
  for (let i = 0; i < d.length; i += 4) {
    const g = ((d[i]! * 299 + d[i + 1]! * 587 + d[i + 2]! * 114) / 1000) | 0
    d[i] = g
    hist[g] = (hist[g] ?? 0) + 1
  }
  // Regangkan antara persentil 1% dan 99%.
  const total = canvas.width * canvas.height
  let acc = 0, lo = 0, hi = 255
  for (let v = 0; v < 256; v++) { acc += hist[v] ?? 0; if (acc >= total * 0.01) { lo = v; break } }
  acc = 0
  for (let v = 255; v >= 0; v--) { acc += hist[v] ?? 0; if (acc >= total * 0.01) { hi = v; break } }
  const span = Math.max(1, hi - lo)
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.max(0, Math.min(255, ((d[i]! - lo) * 255) / span))
    d[i] = d[i + 1] = d[i + 2] = v
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

export interface OcrResult { text: string; guess: ReceiptGuess }

/**
 * Baca struk di perangkat (tanpa kirim foto ke server mana pun). Mesin OCR dan data bahasa Indonesia
 * (~13 MB) dimuat hanya saat fitur ini dipakai dan disimpan di cache untuk pemakaian berikutnya.
 */
export async function scanReceipt(file: File, onProgress: (p: OcrProgress) => void, signal?: AbortSignal): Promise<OcrResult> {
  onProgress({ stage: 'prepare', percent: 0 })
  const canvas = await preprocess(file)
  if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError')
  onProgress({ stage: 'load', percent: 0 })
  const { createWorker, PSM } = await import('tesseract.js')
  const base = import.meta.env.BASE_URL
  const worker = await createWorker('ind', 1, {
    workerPath: `${base}ocr/worker.min.js`,
    corePath: `${base}ocr`,
    langPath: `${base}ocr/lang`,
    gzip: true,
    workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') onProgress({ stage: 'read', percent: Math.round(m.progress * 100) })
      else if (m.status.includes('loading') || m.status.includes('initializ')) onProgress({ stage: 'load', percent: Math.round(m.progress * 100) })
    },
  })
  const onAbort = () => { void worker.terminate() }
  signal?.addEventListener('abort', onAbort)
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: '1' })
    const { data } = await worker.recognize(canvas)
    if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError')
    return { text: data.text, guess: parseReceipt(data.text) }
  } finally {
    signal?.removeEventListener('abort', onAbort)
    await worker.terminate().catch(() => undefined)
  }
}
