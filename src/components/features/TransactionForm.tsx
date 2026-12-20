import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Camera, ScanLine, X } from 'lucide-react'
import { useAppState } from '../../hooks/useAppState'
import { repository } from '../../services/repository'
import { useToast } from '../../context/ToastContext'
import { dateInputToIso, isValidDateInput, toDateInput } from '../../lib/dates'
import { validateTransaction, MAX_NOTE, type TxErrors } from '../../lib/validation'
import { CategoryBadge } from '../ui/CategoryBadge'
import { AmountInput, Field, PickerField, TextArea, TextInput } from '../ui/Controls'
import { Button } from '../ui/Button'
import type { AppState, Transaction, TxType } from '../../types'

const TYPES: Array<{ value: TxType; label: string; icon: typeof ArrowUpRight; tone: string }> = [
  { value: 'income', label: 'Pemasukan', icon: ArrowDownLeft, tone: 'text-income' },
  { value: 'expense', label: 'Pengeluaran', icon: ArrowUpRight, tone: 'text-expense' },
  { value: 'transfer', label: 'Transfer', icon: ArrowLeftRight, tone: 'text-transfer' },
]

/** Pilihan tercepat: kategori/dompet yang paling sering dipakai pada transaksi terbaru. */
function mostUsed(state: AppState, pick: (t: Transaction) => string | undefined, filter: (t: Transaction) => boolean, valid: (id: string) => boolean): string {
  const counts = new Map<string, number>()
  for (const t of state.transactions.slice(-150)) {
    if (t.voidedAt || !filter(t)) continue
    const k = pick(t)
    if (k && valid(k)) counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
}

interface Props {
  editId?: string
  initialType?: TxType
  onDone: () => void
}

export function TransactionForm({ editId, initialType = 'expense', onDone }: Props) {
  const state = useAppState()
  const toast = useToast()
  const editing = useMemo(() => (editId ? state.transactions.find((t) => t.id === editId) : undefined), [editId, state.transactions])
  const walletsActive = state.wallets.filter((w) => !w.archived || w.id === editing?.walletId || w.id === editing?.toWalletId)

  const catFor = (type: TxType) =>
    type === 'transfer'
      ? ''
      : mostUsed(state, (t) => t.categoryId, (t) => t.type === type, (id) => state.categories.some((c) => c.id === id && c.type === type && !c.archived)) ||
        (state.categories.find((c) => c.type === type && !c.archived)?.id ?? '')

  const [type, setType] = useState<TxType>(editing?.type ?? initialType)
  const [amount, setAmount] = useState(editing?.amount ?? 0)
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? catFor(initialType))
  const [walletId, setWalletId] = useState(
    editing?.walletId ??
      (mostUsed(state, (t) => t.walletId, (t) => t.type !== 'transfer', (id) => walletsActive.some((w) => w.id === id)) || (walletsActive[0]?.id ?? '')),
  )
  const [toWalletId, setToWalletId] = useState(editing?.toWalletId ?? '')
  const [date, setDate] = useState(toDateInput(editing ? new Date(editing.date) : new Date()))
  const [note, setNote] = useState(editing?.note ?? '')
  const [errors, setErrors] = useState<TxErrors>({})
  const [submitted, setSubmitted] = useState(false)
  const [receipt, setReceipt] = useState<{ url: string; name: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => () => { if (receipt) URL.revokeObjectURL(receipt.url) }, [receipt])

  const categories = state.categories.filter((c) => c.type === type && (!c.archived || c.id === editing?.categoryId))
  const selectedCat = categories.find((c) => c.id === categoryId)

  const changeType = (next: TxType) => {
    setType(next)
    setCategoryId(catFor(next))
    if (next === 'transfer' && walletId === toWalletId) setToWalletId('')
    setErrors({})
  }

  const buildInput = () => ({
    type,
    amount,
    date: isValidDateInput(date) ? dateInputToIso(date) : 'invalid',
    note,
    walletId,
    ...(type === 'transfer' ? { toWalletId } : { categoryId }),
  })

  const revalidate = (nextInput = buildInput()) => setErrors(validateTransaction(nextInput, state))

  // Setelah percobaan simpan pertama, validasi berjalan langsung saat pengguna memperbaiki isian.
  useEffect(() => {
    if (submitted) revalidate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, amount, categoryId, walletId, toWalletId, date, note, submitted])

  const onFile = (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) return toast('Pilih berkas gambar (foto struk).', { kind: 'error' })
    if (file.size > 10 * 1024 * 1024) return toast('Ukuran foto maksimal 10 MB.', { kind: 'error' })
    if (receipt) URL.revokeObjectURL(receipt.url)
    setReceipt({ url: URL.createObjectURL(file), name: file.name })
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    const input = buildInput()
    const errs = validateTransaction(input, state)
    setErrors(errs)
    if (Object.keys(errs).length) return
    try {
      if (editing) {
        repository.updateTransaction(editing.id, input)
        toast('Perubahan transaksi disimpan.')
      } else {
        repository.addTransaction(input)
        toast('Transaksi berhasil disimpan.')
      }
      onDone()
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.', { kind: 'error' })
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4 pb-1">
      <div role="tablist" aria-label="Jenis transaksi" className="grid grid-cols-3 gap-2">
        {TYPES.map((t) => {
          const active = t.value === type
          return (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => changeType(t.value)}
              className={`press flex flex-col items-center gap-1 rounded-2xl border py-3 text-sm font-semibold transition-colors ${
                active ? 'border-primary-soft/60 bg-peach text-accent' : 'border-line bg-surface text-muted'
              }`}
            >
              <span className={`grid h-9 w-9 place-items-center rounded-full ${active ? 'bg-surface ' + t.tone : ''}`}>
                <t.icon size={20} />
              </span>
              {t.label}
            </button>
          )
        })}
      </div>

      <Field label="Nominal" error={errors.amount} htmlFor="tx-amount">
        <AmountInput id="tx-amount" value={amount} onChange={setAmount} invalid={!!errors.amount} autoFocus={!editing} />
      </Field>

      {type !== 'transfer' && !editing && (
        <div>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} />
          {!receipt ? (
            <Button type="button" variant="soft" size="sm" icon={<ScanLine size={18} />} onClick={() => fileRef.current?.click()}>
              Scan Struk
            </Button>
          ) : (
            <div className="flex items-start gap-3 rounded-2xl border border-line bg-field p-3">
              <img src={receipt.url} alt="Foto struk" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="flex items-center gap-1.5 font-semibold"><Camera size={15} /> Foto struk dipilih</p>
                <p className="mt-0.5 text-muted">
                  Pembacaan otomatis (OCR) belum tersedia di versi ini, jadi isi nominal, tanggal, dan kategori secara manual. Foto belum disimpan bersama transaksi.
                </p>
              </div>
              <button type="button" aria-label="Hapus foto struk" onClick={() => { URL.revokeObjectURL(receipt.url); setReceipt(null) }} className="press grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted hover:bg-peach">
                <X size={18} />
              </button>
            </div>
          )}
        </div>
      )}

      {type === 'transfer' ? (
        <>
          <Field label="Dari dompet" error={errors.wallet} htmlFor="tx-from">
            <PickerField id="tx-from" value={walletId} onChange={setWalletId} placeholder="Pilih dompet asal" invalid={!!errors.wallet}
              options={walletsActive.map((w) => ({ value: w.id, label: w.name }))} />
          </Field>
          <Field label="Ke dompet" error={errors.toWallet} htmlFor="tx-to">
            <PickerField id="tx-to" value={toWalletId} onChange={setToWalletId} placeholder="Pilih dompet tujuan" invalid={!!errors.toWallet}
              options={walletsActive.map((w) => ({ value: w.id, label: w.name, disabled: w.id === walletId }))} />
          </Field>
          <p className="-mt-1 text-xs text-muted">Transfer hanya memindahkan saldo antar dompet, tidak dihitung sebagai pemasukan atau pengeluaran.</p>
        </>
      ) : (
        <>
          <Field label="Kategori" error={errors.category} htmlFor="tx-cat">
            <PickerField id="tx-cat" value={categoryId} onChange={setCategoryId} placeholder="Pilih kategori" invalid={!!errors.category}
              leading={selectedCat ? <CategoryBadge icon={selectedCat.icon} color={selectedCat.color} size="sm" /> : undefined}
              options={categories.map((c) => ({ value: c.id, label: c.name }))} />
          </Field>
          <Field label="Dompet" error={errors.wallet} htmlFor="tx-wallet">
            <PickerField id="tx-wallet" value={walletId} onChange={setWalletId} placeholder="Pilih dompet" invalid={!!errors.wallet}
              options={walletsActive.map((w) => ({ value: w.id, label: w.name }))} />
          </Field>
        </>
      )}

      <Field label="Tanggal" error={errors.date} htmlFor="tx-date">
        <TextInput id="tx-date" type="date" value={date} max={toDateInput(new Date())} onChange={(e) => setDate(e.target.value)} aria-invalid={!!errors.date} />
      </Field>

      <Field label="Catatan (opsional)" error={errors.note} htmlFor="tx-note">
        <TextArea id="tx-note" value={note} maxLength={MAX_NOTE + 40} placeholder="Mis. belanja kebutuhan rumah tangga" onChange={(e) => setNote(e.target.value)} aria-invalid={!!errors.note} />
      </Field>

      <Button type="submit" full>{editing ? 'Simpan Perubahan' : 'Simpan Transaksi'}</Button>
    </form>
  )
}
