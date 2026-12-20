import { useState } from 'react'
import { Database, Eye, FlaskConical, Moon, Trash2 } from 'lucide-react'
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
  const [confirm, setConfirm] = useState<null | 'demo' | 'reset'>(null)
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
          <p className="mb-3 mt-1 text-sm text-muted">
            {repository.mode === 'local'
              ? 'Datamu tersimpan di perangkat ini dan tetap ada setelah aplikasi ditutup. Tetap unduh backup berkala, karena menghapus data browser akan menghapusnya.'
              : 'Penyimpanan perangkat tidak tersedia, jadi data hanya sementara. Unduh backup agar tidak hilang.'}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" icon={<FlaskConical size={18} />} onClick={() => setConfirm('demo')}>Muat Data Contoh</Button>
            <Button variant="outline" icon={<Trash2 size={18} />} onClick={() => setConfirm('reset')}>Hapus Semua Data</Button>
          </div>
        </Card>
        <p className="text-center text-xs text-muted">S-pocket v{APP_VERSION}</p>
      </div>
      <ConfirmDialog open={confirm === 'demo'} icon={FlaskConical} tone="primary" title="Muat data contoh?" text="Semua data yang ada sekarang akan diganti dengan data contoh. Unduh backup dulu jika datamu penting." confirmLabel="Muat Contoh"
        onConfirm={() => { repository.loadDemo(); setConfirm(null); toast('Data contoh dimuat.') }} onCancel={() => setConfirm(null)} />
      <ConfirmDialog open={confirm === 'reset'} icon={Trash2} tone="danger" title="Hapus semua data?" text="Semua transaksi, anggaran, dan target akan dihapus permanen dari perangkat ini dan tidak bisa dikembalikan, kecuali kamu punya file backup." confirmLabel="Hapus Semua"
        onConfirm={() => { repository.reset(); setConfirm(null); toast('Semua data dihapus.') }} onCancel={() => setConfirm(null)} />
    </div>
  )
}
