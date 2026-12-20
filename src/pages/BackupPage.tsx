import { useRef, useState } from 'react'
import { CloudOff, Download, FileUp, Info } from 'lucide-react'
import { useAppState } from '../hooks/useAppState'
import { repository } from '../services/repository'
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
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-peach text-accent"><CloudOff size={22} /></span>
            <div>
              <h2 className="font-bold">Google Drive belum terhubung</h2>
              <p className="mt-1 text-sm text-muted">Backup otomatis ke Google Drive pribadimu akan tersedia pada pembaruan berikutnya, begitu penyimpanan lokal dan akun Google selesai disiapkan. Sampai saat itu, gunakan backup manual di bawah ini.</p>
              <span className="mt-3 inline-block rounded-full bg-peach px-3 py-1 text-xs font-semibold text-accent">Segera hadir</span>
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
          Datamu tersimpan di perangkat ini. Karena menghapus data browser atau mengganti HP akan menghilangkannya, unduh backup secara berkala sampai backup Google Drive tersedia.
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
    </div>
  )
}
