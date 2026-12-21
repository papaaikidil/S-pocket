import { useEffect, useRef, useState } from 'react'
import { Cloud, CloudOff, Download, FileUp, Info, Loader2, LogOut, RefreshCw, TriangleAlert, WifiOff } from 'lucide-react'
import { useAppState } from '../hooks/useAppState'
import { repository } from '../services/repository'
import { driveSync } from '../services/sync'
import { preloadGoogleAuth } from '../services/googleAuth'
import { useDriveSync } from '../hooks/useDriveSync'
import { useToast } from '../context/ToastContext'
import { BackupError, parseBackup, type BackupData } from '../lib/backup'
import { toDateInput, formatDateLong, formatTime } from '../lib/dates'
import { PageHeader } from '../components/ui/PageHeader'
import { Card, SectionHeader } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'

export default function BackupPage() {
  const s = useAppState()
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<{ json: string; data: BackupData; name: string } | null>(null)
  const [lastExport, setLastExport] = useState<Date | null>(null)
  const sync = useDriveSync()
  useEffect(() => preloadGoogleAuth(), [])
  const [confirmDrive, setConfirmDrive] = useState<null | 'restore' | 'overwrite' | 'disconnect'>(null)
  const connected = sync.status !== 'disconnected'
  const when = (iso: string) => `${formatDateLong(new Date(iso))}, ${formatTime(new Date(iso))}`

  const doExport = () => {
    const blob = new Blob([repository.exportData()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `s-pocket-backup-${toDateInput(new Date())}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    setLastExport(new Date())
    toast('Backup diunduh sebagai berkas JSON.')
  }

  const onFile = async (file?: File) => {
    if (!file) return
    if (file.size > 20 * 1024 * 1024) return toast('Berkas terlalu besar (maksimal 20 MB).', { kind: 'error' })
    try {
      const json = await file.text()
      setPending({ json, data: parseBackup(json), name: file.name })
    } catch (e) {
      toast(e instanceof BackupError ? e.message : 'Berkas tidak bisa dibaca.', { kind: 'error' })
    }
  }

  const restore = () => {
    if (!pending) return
    try {
      repository.importData(pending.json)
      setPending(null)
      toast('Data berhasil dipulihkan.')
    } catch (e) {
      setPending(null)
      toast(e instanceof Error ? e.message : 'Gagal memulihkan data.', { kind: 'error' })
    }
  }

  return (
    <div>
      <PageHeader title="Backup Google Drive" back="/lainnya" />
      <div className="space-y-4 lg:max-w-2xl">
        <Card>
          <div className="flex items-start gap-3">
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${sync.status === 'error' ? 'bg-expense-bg text-expense' : 'bg-peach text-accent'}`}>
              {sync.status === 'syncing' ? <Loader2 size={22} className="animate-spin" /> : sync.status === 'offline' ? <WifiOff size={22} /> : sync.status === 'error' || sync.status === 'choose' ? <TriangleAlert size={22} /> : connected ? <Cloud size={22} /> : <CloudOff size={22} />}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-bold">
                {{ disconnected: 'Google Drive belum terhubung', 'needs-login': 'Perlu masuk ulang ke Google', choose: 'Ada backup di Google Drive', idle: 'Tercadangkan di Google Drive', pending: 'Menunggu dicadangkan…', syncing: 'Mencadangkan…', offline: 'Menunggu internet', error: 'Backup ke Drive gagal' }[sync.status]}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {sync.status === 'disconnected' && (sync.error ?? 'Hubungkan akun Google-mu. Datamu dicadangkan otomatis ke folder pribadi aplikasi di Google Drive (tidak bisa melihat berkas Drive lainnya). Aplikasi tetap bisa dipakai tanpa internet.')}
                {sync.status === 'needs-login' && 'Sesi Google berakhir. Ketuk tombol di bawah untuk melanjutkan backup otomatis. Perubahanmu aman di perangkat ini.'}
                {sync.status === 'choose' && sync.remote && `Backup di Drive (${when(sync.remote.modifiedTime)}): ${sync.remote.transactions} transaksi, ${sync.remote.wallets} dompet. Pilih mana yang dipakai. Backup otomatis berhenti sampai kamu memilih.`}
                {sync.status === 'idle' && (sync.lastBackupAt ? `Backup terakhir ${when(sync.lastBackupAt)}. Perubahan berikutnya dicadangkan otomatis.` : 'Terhubung.')}
                {sync.status === 'pending' && 'Perubahan akan dicadangkan beberapa detik lagi.'}
                {sync.status === 'syncing' && 'Jangan tutup aplikasi sebentar.'}
                {sync.status === 'offline' && 'Perubahanmu aman di perangkat ini dan akan dicadangkan otomatis begitu ada internet.'}
                {sync.status === 'error' && (sync.error ?? 'Terjadi kesalahan.')}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {sync.status === 'disconnected' && <Button icon={<Cloud size={18} />} onClick={() => void driveSync.connect()}>Hubungkan Google Drive</Button>}
                {sync.status === 'needs-login' && <Button icon={<Cloud size={18} />} onClick={() => void driveSync.resume(true)}>Masuk Ulang</Button>}
                {sync.status === 'choose' && (
                  <>
                    <Button onClick={() => setConfirmDrive('restore')}>Pulihkan dari Drive</Button>
                    <Button variant="outline" onClick={() => setConfirmDrive('overwrite')}>Pakai Data Perangkat Ini</Button>
                  </>
                )}
                {(sync.status === 'idle' || sync.status === 'error' || sync.status === 'offline' || sync.status === 'pending') && (
                  <Button variant="outline" icon={<RefreshCw size={18} />} onClick={() => void driveSync.backupNow()}>Cadangkan Sekarang</Button>
                )}
                {connected && sync.status !== 'syncing' && <Button variant="outline" icon={<LogOut size={18} />} onClick={() => setConfirmDrive('disconnect')}>Putuskan</Button>}
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <SectionHeader title="Backup Manual" subtitle="Simpan semua data ke satu berkas JSON, lalu pulihkan kapan saja." />
          <dl className="mb-4 grid grid-cols-3 gap-2 text-center text-sm">
            {([['Transaksi', s.transactions.filter((t) => !t.voidedAt).length], ['Dompet', s.wallets.length], ['Kategori', s.categories.length]] as const).map(([k, v]) => (
              <div key={k} className="rounded-2xl bg-peach/60 p-3"><dd className="text-lg font-bold">{v}</dd><dt className="text-xs text-muted">{k}</dt></div>
            ))}
          </dl>
          <div className="grid gap-3 sm:grid-cols-2">
            <Button icon={<Download size={18} />} onClick={doExport}>Unduh Backup</Button>
            <Button variant="outline" icon={<FileUp size={18} />} onClick={() => fileRef.current?.click()}>Pulihkan dari Berkas</Button>
          </div>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }} />
          {lastExport && <p className="mt-3 text-xs text-muted">Backup terakhir diunduh {formatDateLong(lastExport)}, {formatTime(lastExport)}.</p>}
        </Card>

        <p className="flex items-start gap-2 rounded-2xl bg-peach/60 p-3 text-xs text-muted">
          <Info size={16} className="mt-0.5 shrink-0" />
          Datamu selalu tersimpan di perangkat ini lebih dulu. Backup Drive hanya salinan; jika kamu menghapus data browser atau mengganti HP, pulihkan dari Drive atau dari berkas backup.
        </p>
      </div>

      <ConfirmDialog
        open={!!pending}
        icon={FileUp}
        tone="primary"
        title="Pulihkan data?"
        text={pending ? `Semua data saat ini akan diganti isi "${pending.name}": ${pending.data.transactions.length} transaksi, ${pending.data.wallets.length} dompet, ${pending.data.categories.length} kategori. Tindakan ini tidak bisa diurungkan.` : ''}
        confirmLabel="Pulihkan"
        onConfirm={restore}
        onCancel={() => setPending(null)}
      />
      <ConfirmDialog open={confirmDrive === 'restore'} icon={Cloud} tone="primary" title="Pulihkan dari Drive?"
        text="Semua data di perangkat ini akan diganti dengan backup dari Google Drive. Tindakan ini tidak bisa diurungkan."
        confirmLabel="Pulihkan"
        onConfirm={() => { setConfirmDrive(null); driveSync.restoreFromDrive().then(() => toast('Data dipulihkan dari Google Drive.')).catch((e: unknown) => toast(e instanceof Error ? e.message : 'Gagal memulihkan.', { kind: 'error' })) }}
        onCancel={() => setConfirmDrive(null)} />
      <ConfirmDialog open={confirmDrive === 'overwrite'} icon={Cloud} tone="primary" title="Timpa backup di Drive?"
        text="Backup yang ada di Google Drive akan diganti dengan data di perangkat ini. Backup lama tidak bisa dikembalikan."
        confirmLabel="Timpa Backup"
        onConfirm={() => { setConfirmDrive(null); void driveSync.useDeviceData() }}
        onCancel={() => setConfirmDrive(null)} />
      <ConfirmDialog open={confirmDrive === 'disconnect'} icon={LogOut} tone="primary" title="Putuskan Google Drive?"
        text="Backup otomatis berhenti. Datamu di perangkat ini dan backup yang sudah ada di Drive tidak dihapus."
        confirmLabel="Putuskan"
        onConfirm={() => { setConfirmDrive(null); void driveSync.disconnect() }}
        onCancel={() => setConfirmDrive(null)} />
    </div>
  )
}
