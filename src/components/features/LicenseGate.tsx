import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { KeyRound, Lock, ShieldCheck } from 'lucide-react'
import { useLicense } from '../../hooks/useLicense'
import { license } from '../../services/licenseInstance'
import { lockText } from '../../services/license'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Field, TextInput } from '../ui/Controls'

/** Formulir memasukkan kode; dipakai di layar aktivasi dan di halaman Lisensi. */
export function CodeForm({ submitLabel = 'Aktifkan' }: { submitLabel?: string }) {
  const s = useLicense()
  const [code, setCode] = useState('')
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        void license.activate(code).then((ok) => ok && setCode(''))
      }}
    >
      <Field label="Kode lisensi" htmlFor="license-code" {...(s.error ? { error: s.error } : {})}>
        <TextInput
          id="license-code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="SPK-XXXX-XXXX-XXXX"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          className="font-mono tracking-wider"
        />
      </Field>
      <Button type="submit" full icon={<KeyRound size={18} />} disabled={s.busy || code.trim().length < 12}>
        {s.busy ? 'Memeriksa…' : submitLabel}
      </Button>
      {s.offerTransfer && (
        <Card className="!bg-peach/60">
          <p className="text-sm">
            Kode ini sedang aktif di <b>{s.offerTransfer.takenBy ?? 'perangkat lain'}</b>. Satu lisensi hanya untuk satu perangkat. Pindahkan ke perangkat ini? Perangkat lama akan berhenti bisa menambah data.
          </p>
          <Button type="button" variant="soft" full className="mt-3" disabled={s.busy} onClick={() => void license.activate(s.offerTransfer!.code, 'transfer')}>
            Pindahkan ke Perangkat Ini
          </Button>
        </Card>
      )}
    </form>
  )
}

function ActivationScreen() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-5 py-10">
      <div className="flex flex-col items-center gap-3 text-center">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-16 w-16 rounded-2xl" />
        <h1 className="text-2xl font-extrabold tracking-tight text-accent">Aktifkan S-pocket</h1>
        <p className="text-sm text-muted">Masukkan kode lisensi dari penjual. Cukup sekali; setelah itu aplikasi tetap jalan tanpa internet.</p>
      </div>
      <Card>
        <CodeForm />
      </Card>
      <p className="flex items-start gap-2 text-xs text-muted">
        <ShieldCheck size={16} className="mt-0.5 shrink-0" />
        Datamu tetap di perangkatmu dan Google Drive milikmu sendiri. Server lisensi hanya mencatat kode dan nama perangkat.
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
