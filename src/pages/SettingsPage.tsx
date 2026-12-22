import { useState } from 'react'
import { Check, Database, Eye, FlaskConical, Moon, Palette, RotateCcw, Trash2 } from 'lucide-react'
import { ACCENTS, isHex } from '../lib/palette'
import { repository } from '../services/repository'
import { driveSync } from '../services/sync'
import { usePrefs, type ThemePref } from '../context/PrefsContext'
import { useToast } from '../context/ToastContext'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { Segmented, Toggle } from '../components/ui/Controls'
import { APP_VERSION } from './MorePage'

export default function SettingsPage() {
  const { theme, setTheme, hideBalance, setHideBalance, accent, setAccent } = usePrefs()
  const toast = useToast()
  const [confirm, setConfirm] = useState<null | 'demo' | 'reset' | 'app'>(null)
  const [resetting, setResetting] = useState(false)
  /** Reset penuh: putuskan Drive (agar data kosong tidak menimpa backup), hapus data & pengaturan, lalu muat ulang. Lisensi dipertahankan. */
  const resetApp = async () => {
    setResetting(true)
    try { await driveSync.disconnect() } catch { /* abaikan, tetap lanjut */ }
    repository.reset()
    try { localStorage.removeItem('spocket:prefs') } catch { /* abaikan */ }
    await new Promise((r) => setTimeout(r, 600))
    window.location.replace('/')
  }
  return (
    <div>
      <PageHeader title="Pengaturan" back="/lainnya" />
      <div className="space-y-4 lg:max-w-2xl">
        <Card>
          <div className="flex items-center gap-2 font-bold"><Moon size={18} /> Tampilan</div>
          <p className="mb-3 mt-1 text-sm text-muted">Pilih tema terang, gelap, atau ikuti pengaturan perangkat.</p>
          <Segmented<ThemePref> label="Tema aplikasi" value={theme} onChange={setTheme} options={[{ value: 'light', label: 'Terang' }, { value: 'dark', label: 'Gelap' }, { value: 'system', label: 'Sistem' }]} />
          <p className="mb-2 mt-5 text-sm font-semibold">Warna tema</p>
          <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Warna tema">
            {ACCENTS.map((a) => (
              <button
                key={a.id}
                type="button"
                role="radio"
                aria-checked={accent === a.id}
                aria-label={a.label}
                title={a.label}
                onClick={() => setAccent(a.id)}
                className={`press grid h-11 w-11 place-items-center rounded-full text-white ring-offset-2 ring-offset-[var(--card)] transition-shadow ${accent === a.id ? 'ring-2 ring-[var(--ink)]' : ''}`}
                style={{ background: a.swatch }}
              >
                {accent === a.id && <Check size={20} strokeWidth={3} />}
              </button>
            ))}
            <label
              title="Warna sendiri"
              className={`press relative grid h-11 w-11 cursor-pointer place-items-center overflow-hidden rounded-full text-white ring-offset-2 ring-offset-[var(--card)] ${isHex(accent) ? 'ring-2 ring-[var(--ink)]' : ''}`}
              style={{ background: isHex(accent) ? accent : 'conic-gradient(#e5484d, #f5a524, #46a758, #0090ff, #8e4ec6, #e5484d)' }}
            >
              {isHex(accent) ? <Check size={20} strokeWidth={3} /> : <Palette size={18} />}
              <input type="color" aria-label="Pilih warna sendiri" value={isHex(accent) ? accent : '#8d4654'} onChange={(e) => setAccent(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
            </label>
          </div>
          <p className="mt-2 text-xs text-muted">Pilih warna siap pakai, atau ketuk lingkaran pelangi untuk warna sendiri.</p>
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
          <div className="mt-4 border-t border-line pt-4">
            <div className="flex items-center gap-2 font-bold"><RotateCcw size={18} /> Reset Aplikasi</div>
            <p className="mb-3 mt-1 text-sm text-muted">Kembalikan aplikasi seperti baru: data, tema, dan koneksi Google Drive dihapus dari perangkat ini. File backup di Drive tidak ikut terhapus, dan lisensimu tetap aktif.</p>
            <Button variant="outline" className="!text-expense" icon={<RotateCcw size={18} />} onClick={() => setConfirm('app')}>Reset Aplikasi</Button>
          </div>
        </Card>
        <p className="text-center text-xs text-muted">S-pocket v{APP_VERSION}</p>
      </div>
      <ConfirmDialog open={confirm === 'demo'} icon={FlaskConical} tone="primary" title="Muat data contoh?" text="Semua data yang ada sekarang akan diganti dengan data contoh. Unduh backup dulu jika datamu penting." confirmLabel="Muat Contoh"
        onConfirm={() => { repository.loadDemo(); setConfirm(null); toast('Data contoh dimuat.') }} onCancel={() => setConfirm(null)} />
      <ConfirmDialog open={confirm === 'reset'} icon={Trash2} tone="danger" title="Hapus semua data?" text="Semua transaksi, anggaran, dan target akan dihapus permanen dari perangkat ini dan tidak bisa dikembalikan, kecuali kamu punya file backup." confirmLabel="Hapus Semua"
        onConfirm={() => { repository.reset(); setConfirm(null); toast('Semua data dihapus.') }} onCancel={() => setConfirm(null)} />
      <ConfirmDialog open={confirm === 'app'} icon={RotateCcw} tone="danger" title="Reset aplikasi?" text="Semua data, pengaturan tampilan, dan koneksi Google Drive di perangkat ini akan dihapus, lalu aplikasi dimuat ulang. Backup di Drive tetap aman dan bisa dipulihkan lagi. Unduh backup dulu jika perlu." confirmLabel={resetting ? 'Mereset…' : 'Reset'}
        onConfirm={() => { if (!resetting) void resetApp() }} onCancel={() => { if (!resetting) setConfirm(null) }} />
    </div>
  )
}
