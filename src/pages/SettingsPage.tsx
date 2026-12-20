import { useState } from 'react'
import { Database, Eye, Moon, RotateCcw } from 'lucide-react'
import { repository } from '../services/repository'
import { usePrefs, type ThemePref } from '../context/PrefsContext'
import { useToast } from '../context/ToastContext'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { Segmented, Toggle } from '../components/ui/Controls'
import { APP_VERSION } from './MorePage'

export default function SettingsPage() {
  const { theme, setTheme, hideBalance, setHideBalance } = usePrefs()
  const toast = useToast()
  const [confirm, setConfirm] = useState(false)
  return (
    <div>
      <PageHeader title="Pengaturan" back="/lainnya" />
      <div className="space-y-4 lg:max-w-2xl">
        <Card>
          <div className="flex items-center gap-2 font-bold"><Moon size={18} /> Tampilan</div>
          <p className="mb-3 mt-1 text-sm text-muted">Pilih tema terang, gelap, atau ikuti pengaturan perangkat.</p>
          <Segmented<ThemePref> label="Tema aplikasi" value={theme} onChange={setTheme} options={[{ value: 'light', label: 'Terang' }, { value: 'dark', label: 'Gelap' }, { value: 'system', label: 'Sistem' }]} />
        </Card>
        <Card>
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 font-bold"><Eye size={18} /> Sembunyikan saldo</div>
              <p className="mt-1 text-sm text-muted">Saldo ditampilkan sebagai titik-titik di Beranda dan Dompet.</p>
            </div>
            <Toggle checked={hideBalance} onChange={setHideBalance} label="Sembunyikan saldo" />
          </div>
        </Card>
        <Card>
          <div className="flex items-center gap-2 font-bold"><Database size={18} /> Data</div>
          <p className="mb-3 mt-1 text-sm text-muted">Data di versi ini adalah data contoh. Kembalikan ke kondisi awal kapan saja.</p>
          <Button variant="outline" icon={<RotateCcw size={18} />} onClick={() => setConfirm(true)}>Kembalikan Data Contoh</Button>
        </Card>
        <p className="text-center text-xs text-muted">S-pocket v{APP_VERSION}</p>
      </div>
      <ConfirmDialog open={confirm} icon={RotateCcw} tone="primary" title="Kembalikan data contoh?" text="Semua perubahan yang kamu buat akan hilang dan data kembali ke contoh awal." confirmLabel="Kembalikan"
        onConfirm={() => { repository.reset(); setConfirm(false); toast('Data contoh dikembalikan.') }} onCancel={() => setConfirm(false)} />
    </div>
  )
}
