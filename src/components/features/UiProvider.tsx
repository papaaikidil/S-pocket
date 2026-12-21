import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { UiContext, type UiApi } from '../../context/UiContext'
import { useToast } from '../../context/ToastContext'
import { repository } from '../../services/repository'
import { useDriveSync } from '../../hooks/useDriveSync'
import { Overlay } from '../ui/Overlay'
import { TransactionForm } from './TransactionForm'
import { TransactionDetail } from './TransactionDetail'
import { Notifications } from './Notifications'
import { UpdateBanner } from './UpdateBanner'
import type { TxType } from '../../types'

interface FormSheet { key: number; editId?: string; type?: TxType }

/** Menyediakan jendela global: tambah/ubah transaksi, detail transaksi, notifikasi. */
export function UiProvider({ children }: { children: ReactNode }) {
  const [form, setForm] = useState<FormSheet | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [notifOpen, setNotifOpen] = useState(false)
  const keyRef = useRef(1)
  const toast = useToast()

  // Login Google tidak pernah dibuka otomatis. Cukup kabari sekali per sesi bahwa backup menunggu satu ketukan.
  const drive = useDriveSync()
  const toldLogin = useRef(false)
  useEffect(() => {
    if (drive.status !== 'needs-login' || toldLogin.current) return
    toldLogin.current = true
    toast('Backup Google Drive menunggu. Buka Lainnya, Backup, lalu ketuk Masuk Ulang. Datamu aman di perangkat.', { kind: 'info' })
  }, [drive.status, toast])

  // Kegagalan penyimpanan ke perangkat harus terlihat oleh pengguna, bukan diam-diam.
  useEffect(() => repository.subscribeErrors((m) => toast(m, { kind: 'error' })), [toast])

  // Isi jendela dipertahankan selama animasi keluar berjalan.
  const lastForm = useRef<FormSheet | null>(null)
  if (form) lastForm.current = form
  const lastDetail = useRef<string | null>(null)
  if (detailId) lastDetail.current = detailId

  const api = useMemo<UiApi>(
    () => ({
      openAdd: (type) => setForm({ key: keyRef.current++, type }),
      openEdit: (id) => setForm({ key: keyRef.current++, editId: id }),
      openDetail: (id) => setDetailId(id),
      openNotifications: () => setNotifOpen(true),
    }),
    [],
  )
  const closeForm = useCallback(() => setForm(null), [])
  const closeDetail = useCallback(() => setDetailId(null), [])
  const closeNotif = useCallback(() => setNotifOpen(false), [])

  const f = lastForm.current
  return (
    <UiContext.Provider value={api}>
      {children}
      <UpdateBanner />
      <Overlay open={!!form} onClose={closeForm} title={f?.editId ? 'Ubah Transaksi' : 'Tambah Transaksi'}>
        {f && <TransactionForm key={f.key} editId={f.editId} initialType={f.type} onDone={closeForm} />}
      </Overlay>
      <Overlay open={!!detailId} onClose={closeDetail} title="Detail Transaksi">
        {lastDetail.current && <TransactionDetail id={lastDetail.current} onClose={closeDetail} />}
      </Overlay>
      <Overlay open={notifOpen} onClose={closeNotif} title="Notifikasi">
        <Notifications onClose={closeNotif} />
      </Overlay>
    </UiContext.Provider>
  )
}
