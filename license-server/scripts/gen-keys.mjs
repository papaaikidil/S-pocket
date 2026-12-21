// Membuat sepasang kunci tanda tangan. Jalankan SEKALI:  node scripts/gen-keys.mjs
// - PRIVATE: simpan sebagai secret di Cloudflare (jangan di-commit, jangan dikirim lewat chat).
// - PUBLIC : aman dan memang harus ditaruh di kode aplikasi.
import { webcrypto as c } from 'node:crypto'
const { publicKey, privateKey } = await c.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const pub = await c.subtle.exportKey('jwk', publicKey)
const prv = await c.subtle.exportKey('jwk', privateKey)
console.log('PUBLIC (taruh di aplikasi):\n' + JSON.stringify({ kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y }))
console.log('\nPRIVATE (simpan sebagai secret LICENSE_PRIVATE_JWK):\n' + JSON.stringify(prv))
