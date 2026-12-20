import { useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from './useReducedMotion'

// Nilai terakhir yang sudah ditampilkan per kunci, supaya pindah halaman tidak mengulang animasi.
const shown = new Map<string, number>()

/** Animasi angka singkat: hanya saat pertama tampil atau saat nilainya berubah. */
export function useCountUp(key: string, value: number, duration = 650): number {
  const [display, setDisplay] = useState(() => shown.get(key) ?? 0)
  const from = useRef(display)

  useEffect(() => {
    if (prefersReducedMotion() || from.current === value) {
      from.current = value
      shown.set(key, value)
      setDisplay(value)
      return
    }
    const start = performance.now()
    const begin = from.current
    let raf = 0
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - p, 3)
      const v = Math.round(begin + (value - begin) * eased)
      from.current = v
      setDisplay(v)
      if (p < 1) raf = requestAnimationFrame(tick)
      else shown.set(key, value)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [key, value, duration])

  return display
}
