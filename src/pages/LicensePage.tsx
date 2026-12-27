import { useState } from 'react'
import { BadgeCheck, LogOut, RefreshCw } from 'lucide-react'
import { useLicense } from '../hooks/useLicense'
import { license } from '../services/licenseInstance'
import { lockText } from '../services/license'
import { useToast } from '../context/ToastContext'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { GoogleLoginForm } from '../components/features/LicenseGate'

const PLAN: Record<string, string> = { monthly: 'Bulanan', yearly: 'Tahunan', lifetime: 'Seumur hidup' }
const fmt = (ms: number) => new Date(ms).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })

export default function LicensePage() {
  const s = useLicense()
  const toast = useToast()
  const [confirm, setConfirm] = useState(false)

  if (!license.enforced) {
    return (
      <div>
        <PageHeader title="Lisensi" back="/lainnya" />
        <Card className="lg:max-w-2xl"><p className="text-sm text-muted">Lisensi belum diberlakukan pada versi ini.</p></Card>
      </div>
    )
  }

  const locked = s.status === 'locked'
  return (
    <div>
      <PageHeader title="Lisensi" back="/lainnya" />
      <div className="space-y-4 lg:max-w-2xl">
        <Card>
          <div className="flex items-center gap-2 font-bold">
            <BadgeCheck size={18} /> {locked ? 'Lisensi terkunci' : 'Lisensi aktif'}
          </div>
          <dl className="mt-3 space-y-1.5 text-sm">
            {s.email && <div className="flex justify-between gap-4"><dt className="text-muted">Akun</dt><dd className="font-semibold">{s.email}</dd></div>}
            <div className="flex justify-between gap-4"><dt className="text-muted">Paket</dt><dd className="font-semibold">{s.plan ? PLAN[s.plan] : '-'}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Berlaku sampai</dt><dd className="font-semibold">{s.expiresAt === null ? 'Selamanya' : s.expiresAt ? fmt(s.expiresAt) : '-'}</dd></div>
          </dl>
          {locked && s.reason && <p className="mt-3 text-sm text-expense">{lockText(s.reason)} Datamu aman dan tetap bisa dilihat serta diunduh.</p>}
          {s.error && <p className="mt-3 text-sm text-expense">{s.error}</p>}
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" icon={<RefreshCw size={18} />} disabled={s.busy} onClick={() => void license.refresh().then(() => toast('Lisensi diperiksa.'))}>Periksa Sekarang</Button>
            <Button variant="outline" icon={<LogOut size={18} />} disabled={s.busy} onClick={() => setConfirm(true)}>Lepas dari Perangkat Ini</Button>
          </div>
        </Card>
        <Card>
          <div className="mb-3 font-bold">{locked ? 'Masuk lagi atau perpanjang' : 'Ganti akun / pakai kode lain'}</div>
          <GoogleLoginForm submitLabel="Masuk dengan Google" />
        </Card>
      </div>
      <ConfirmDialog open={confirm} icon={LogOut} tone="primary" title="Lepas lisensi dari perangkat ini?" text="Lisensi bisa dipakai di perangkat lain. Datamu di perangkat ini tidak dihapus, tetapi aplikasi akan meminta masuk lagi." confirmLabel="Lepas"
        onConfirm={() => { setConfirm(false); void license.release() }} onCancel={() => setConfirm(false)} />
    </div>
  )
}
