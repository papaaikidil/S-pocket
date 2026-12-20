import { useEffect, useRef, useState } from 'react'

/** Lebar elemen (px) agar grafik menyesuaikan layar tanpa overflow. */
export function useWidth<T extends HTMLElement>(fallback = 300) {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(fallback)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(Math.max(120, Math.floor(el.clientWidth)))
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(120, Math.floor(entry.contentRect.width)))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}
