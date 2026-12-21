import { describe, expect, it } from 'vitest'
import { ACCENTS, hexToHue, hueOf, isHex, themeVars, THEME_VAR_NAMES } from './palette'

describe('palet warna', () => {
  it('hexToHue', () => {
    expect(hexToHue('#ff0000')).toBe(0)
    expect(hexToHue('#00ff00')).toBe(120)
    expect(hexToHue('#0000ff')).toBe(240)
    expect(hexToHue('#808080')).toBe(0)
  })
  it('hueOf: id, kustom, dan bawaan', () => {
    expect(hueOf('maroon')).toBeNull()
    expect(hueOf('laut')).toBe(213)
    expect(hueOf('#00ff00')).toBe(120)
    expect(hueOf('tidak-ada')).toBeNull()
    expect(isHex('#12abEF')).toBe(true)
    expect(isHex('red')).toBe(false)
  })
  it('semua variabel hanya variabel yang dikenal, terang dan gelap', () => {
    for (const a of ACCENTS) {
      if (a.hue === null) continue
      for (const dark of [false, true]) {
        const v = themeVars(a.hue, dark)
        expect(Object.keys(v).every((k) => THEME_VAR_NAMES.includes(k))).toBe(true)
        expect(v['--primary']).toBeTruthy()
      }
    }
  })
})
