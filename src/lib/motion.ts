/**
 * Memulai animasi CSS yang sengaja ditahan (animation-play-state: paused) SETELAH isi baru selesai
 * dirender dan digambar. Animasi CSS berjalan berdasarkan waktu: jika dimulai bersamaan dengan render yang
 * berat, frame pertama yang tampil sudah "loncat" jauh dan terasa patah. Dengan dimulai sesudahnya, gerakan
 * berjalan di compositor dari awal sampai akhir.
 * Mengembalikan fungsi pembatal. Ada cadangan timer agar tab yang tersembunyi (tanpa rAF) tidak membuat
 * elemen tertahan tak terlihat.
 */
export function startAnimationsAfterPaint(...els: Array<HTMLElement | null | undefined>): () => void {
  let done = false
  const go = () => {
    if (done) return
    done = true
    for (const e of els) if (e) e.style.animationPlayState = 'running'
  }
  let r2 = 0
  const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(go) })
  const t = setTimeout(go, 400)
  return () => { done = true; cancelAnimationFrame(r1); cancelAnimationFrame(r2); clearTimeout(t) }
}

/** Gaya awal untuk elemen yang animasinya dimulai lewat startAnimationsAfterPaint. */
export const HOLD_ANIMATION = { animationPlayState: 'paused' } as const
