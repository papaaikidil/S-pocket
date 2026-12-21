/** Palet warna tema. Setiap warna diturunkan dari satu rona (hue) agar terang dan gelap tetap serasi dan terbaca. */

export interface Accent { id: string; label: string; /** rona 0-360; null = warna bawaan (maroon) apa adanya */ hue: number | null; swatch: string }

export const ACCENTS: Accent[] = [
  { id: 'maroon', label: 'Maroon', hue: null, swatch: '#8D4654' },
  { id: 'mawar', label: 'Mawar', hue: 335, swatch: hsl(335, 42, 44) },
  { id: 'jingga', label: 'Jingga', hue: 22, swatch: hsl(22, 60, 42) },
  { id: 'emas', label: 'Emas', hue: 42, swatch: hsl(42, 70, 36) },
  { id: 'hutan', label: 'Hutan', hue: 145, swatch: hsl(145, 38, 36) },
  { id: 'teal', label: 'Teal', hue: 182, swatch: hsl(182, 50, 33) },
  { id: 'laut', label: 'Laut', hue: 213, swatch: hsl(213, 52, 44) },
  { id: 'ungu', label: 'Ungu', hue: 270, swatch: hsl(270, 38, 46) },
]

function hsl(h: number, s: number, l: number): string {
  return `hsl(${Math.round(h)} ${s}% ${l}%)`
}

export const isHex = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v)

export function hexToHue(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  if (d === 0) return 0
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return (Math.round(h * 60) + 360) % 360
}

/** Rona dari pilihan tersimpan: id palet, atau kode warna kustom (#rrggbb). null = bawaan. */
export function hueOf(choice: string): number | null {
  if (isHex(choice)) return hexToHue(choice)
  return ACCENTS.find((a) => a.id === choice)?.hue ?? null
}

/** Variabel CSS yang menimpa bawaan untuk rona tertentu. */
export function themeVars(hue: number, dark: boolean): Record<string, string> {
  const h = hue
  if (dark) {
    return {
      '--bg': hsl(h, 16, 9.5), '--card': hsl(h, 14, 13), '--primary': hsl(h, 36, 50), '--primary-soft': hsl(h, 40, 65),
      '--accent': hsl(h, 62, 79), '--peach': hsl(h, 18, 19), '--line': hsl(h, 12, 20), '--field': hsl(h, 14, 11),
      '--hero-from': hsl(h, 38, 34), '--hero-to': hsl(h, 32, 43), '--nav-bg': hsl(h, 14, 13),
    }
  }
  return {
    '--bg': hsl(h, 100, 97.5), '--primary': hsl(h, 38, 41), '--primary-soft': hsl(h, 35, 60), '--accent': hsl(h, 38, 41),
    '--peach': hsl(h, 70, 90), '--line': hsl(h, 30, 92), '--field': hsl(h, 100, 97.5),
    '--hero-from': hsl(h, 38, 41), '--hero-to': hsl(h, 32, 53),
    '--shadow': `0 2px 14px hsl(${h} 38% 41% / 0.09)`,
  }
}

export const THEME_VAR_NAMES = ['--bg', '--card', '--primary', '--primary-soft', '--accent', '--peach', '--line', '--field', '--hero-from', '--hero-to', '--nav-bg', '--shadow']
