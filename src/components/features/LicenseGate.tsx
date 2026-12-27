import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Lock, LogIn, ShieldCheck } from 'lucide-react'
import { useLicense } from '../../hooks/useLicense'
import { license } from '../../services/licenseInstance'
import { lockText } from '../../services/license'
import { preloadGoogleAuth, requestIdentityToken } from '../../services/googleAuth'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Field, TextInput } from '../ui/Controls'

/** Masuk dengan Google (lisensi terikat ke email). Kode opsional untuk akun yang belum punya lisensi. */
export function GoogleLoginForm({ submitLabel = 'Masuk dengan Google' }: { submitLabel?: string }) {
  const s = useLicense()
  const [code, setCode] = useState('')
  const [showCode, setShowCode] = useState(false)
  const [localError, setLocalError] = useState('')
  const go = async () => {
    setLocalError('')
    preloadGoogleAuth()
    try {
      const token = await requestIdentityToken()
      const ok = await license.login(token, code)
      if (ok) setCode('')
    } catch (e) {
      setLocalError(e instanceof Error && e.message ? e.message : 'Gagal masuk ke Google.')
    }
  }
  const error = localError || s.error
  return (
    <div className="space-y-3">
      <Button type="button" full icon={<LogIn size={18} />} disabled={s.busy} onClick={() => void go()}>
        {s.busy ? 'Memeriksa…' : submitLabel}
      </Button>
      {error && <p role="alert" className="text-sm text-expense">{error}</p>}
      {showCode ? (
        <Field label="Kode lisensi (jika diberi penjual)" htmlFor="license-code">
          <TextInput id="license-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="SPK-XXXX-XXXX-XXXX" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} className="font-mono tracking-wider" />
        </Field>
      ) : (
        <button type="button" className="press w-full text-center text-sm font-semibold text-accent" onClick={() => setShowCode(true)}>Punya kode lisensi?</button>
      )}
    </div>
  )
}

function ActivationScreen() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-5 py-10">
      <div className="flex flex-col items-center gap-3 text-center">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-16 w-16 rounded-2xl" />
        <h1 className="text-2xl font-extrabold tracking-tight text-accent">Masuk ke S-pocket</h1>
        <p className="text-sm text-muted">Masuk dengan akun Google yang didaftarkan ke penjual. Setelah itu aplikasi tetap jalan tanpa internet.</p>
      </div>
      <Card>
        <GoogleLoginForm />
      </Card>
      <p className="flex items-start gap-2 text-xs text-muted">
        <ShieldCheck size={16} className="mt-0.5 shrink-0" />
        Datamu tetap di perangkatmu dan Google Drive milikmu sendiri. Server lisensi hanya mencatat email, kode, dan nama perangkat.
      </p>
    </main>
  )
}

function LockedBanner() {
  const s = useLicense()
  const nav = useNavigate()
  if (s.status !== 'locked' || !s.reason) return null
  return (
    <div role="status" className="sticky top-0 z-[45] flex items-center gap-3 bg-expense px-4 py-2.5 text-sm text-white">
      <Lock size={16} className="shrink-0" />
      <span className="flex-1">{lockText(s.reason)} Data masih bisa dilihat dan diunduh.</span>
      <button type="button" className="press shrink-0 rounded-lg bg-white/20 px-3 py-1 font-semibold" onClick={() => nav('/lainnya/lisensi')}>Kelola</button>
    </div>
  )
}

/** Menahan seluruh aplikasi sampai lisensi aktif; bila lisensi habis, data tetap terbuka tapi terkunci dari perubahan. */
export function LicenseGate({ children }: { children: ReactNode }) {
  const s = useLicense()
  if (s.status === 'checking') return null
  if (s.status === 'unlicensed') return <ActivationScreen />
  return (
    <>
      <LockedBanner />
      {children}
    </>
  )
}
