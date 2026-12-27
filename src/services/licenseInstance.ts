import { LICENSE_API, LICENSE_ENABLED, LICENSE_PUBLIC_KEY } from '../config'
import { LicenseManager } from './license'
import { repository } from './repository'

const store = (() => {
  try {
    localStorage.getItem('x')
    return localStorage
  } catch {
    return undefined
  }
})()

export const license = new LicenseManager({ apiUrl: LICENSE_ENABLED ? LICENSE_API : '', publicKey: LICENSE_ENABLED ? LICENSE_PUBLIC_KEY : '', ...(store ? { store } : {}) })

// Saat lisensi habis/dicabut, perubahan data ditolak (data tetap bisa dilihat dan diekspor).
repository.writeGuard = () => license.writeBlockMessage()
