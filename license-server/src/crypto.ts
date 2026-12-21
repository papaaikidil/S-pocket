import type { TicketPayload } from './types'

const enc = new TextEncoder()
const dec = new TextDecoder()

export const b64u = {
  encode(bytes: Uint8Array): string {
    let s = ''
    for (const b of bytes) s += String.fromCharCode(b)
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  },
  decode(text: string): Uint8Array<ArrayBuffer> {
    const s = text.replace(/-/g, '+').replace(/_/g, '/')
    const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4))
    return Uint8Array.from(bin, (c) => c.charCodeAt(0))
  },
}

const ALGO = { name: 'ECDSA', namedCurve: 'P-256' } as const
const SIGN = { name: 'ECDSA', hash: 'SHA-256' } as const

export async function signTicket(payload: TicketPayload, privateJwk: string): Promise<string> {
  const key = await crypto.subtle.importKey('jwk', JSON.parse(privateJwk), ALGO, false, ['sign'])
  const body = b64u.encode(enc.encode(JSON.stringify(payload)))
  const sig = await crypto.subtle.sign(SIGN, key, enc.encode(body))
  return `${body}.${b64u.encode(new Uint8Array(sig))}`
}

export async function verifyTicket(ticket: string, publicJwk: string): Promise<TicketPayload | null> {
  try {
    const [body, sig] = ticket.split('.')
    if (!body || !sig) return null
    const key = await crypto.subtle.importKey('jwk', JSON.parse(publicJwk), ALGO, false, ['verify'])
    const ok = await crypto.subtle.verify(SIGN, key, b64u.decode(sig), enc.encode(body))
    if (!ok) return null
    const p = JSON.parse(dec.decode(b64u.decode(body))) as TicketPayload
    return p.v === 1 ? p : null
  } catch {
    return null
  }
}

/** Perbandingan rahasia yang tidak bocor lewat waktu: bandingkan hash SHA-256 keduanya. */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))])
  const x = new Uint8Array(ha)
  const y = new Uint8Array(hb)
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= x[i]! ^ y[i]!
  return diff === 0
}

const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ' // 32 huruf/angka tanpa 0 O 1 I
export function generateCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  const chars = Array.from(bytes, (b) => ALPHABET[b & 31]!).join('')
  return `SPK-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`
}

/** Merapikan kode yang diketik pembeli: huruf besar, tanpa spasi/strip berlebih. */
export function normalizeCode(input: string): string {
  let s = input.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (s.startsWith('SPK')) s = s.slice(3)
  if (s.length !== 12) return ''
  return `SPK-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`
}

/** Membuat pasangan kunci tanda tangan baru (JWK). */
export async function generateKeyPair(): Promise<{ privateJwk: string; publicJwk: string }> {
  const k = await crypto.subtle.generateKey(ALGO, true, ['sign', 'verify'])
  const pub = (await crypto.subtle.exportKey('jwk', k.publicKey)) as JsonWebKey
  const prv = await crypto.subtle.exportKey('jwk', k.privateKey)
  return { privateJwk: JSON.stringify(prv), publicJwk: JSON.stringify({ kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y }) }
}
