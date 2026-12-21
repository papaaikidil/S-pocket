import { useRef, useState } from 'react'
import { Camera, Trash2 } from 'lucide-react'
import { useAppState } from '../hooks/useAppState'
import { repository } from '../services/repository'
import { useToast } from '../context/ToastContext'
import { fileToAvatarDataUrl } from '../lib/image'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Avatar } from '../components/ui/Avatar'
import { Field, TextInput } from '../components/ui/Controls'

export default function ProfilePage() {
  const { profile } = useAppState()
  const toast = useToast()
  const [name, setName] = useState(profile.name)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    try { repository.updateProfile({ name }); setError(''); toast('Profil disimpan.') }
    catch (err) { setError(err instanceof Error ? err.message : 'Gagal menyimpan.') }
  }
  const pickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      repository.updateProfile({ photo: await fileToAvatarDataUrl(file) })
      toast('Foto profil diperbarui.')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memasang foto.', { kind: 'error' })
    } finally { setBusy(false) }
  }
  const removePhoto = () => {
    try { repository.updateProfile({ photo: '' }); toast('Foto profil dihapus.') }
    catch (err) { toast(err instanceof Error ? err.message : 'Gagal menghapus foto.', { kind: 'error' }) }
  }
  return (
    <div>
      <PageHeader title="Profil" back="/lainnya" />
      <Card className="lg:max-w-xl">
        <div className="mb-5 flex flex-col items-center gap-3">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} aria-label="Ubah foto profil" className="press relative rounded-full">
            <Avatar profile={{ name, ...(profile.photo ? { photo: profile.photo } : {}) }} className="h-24 w-24 text-4xl" />
            <span className="absolute -bottom-1 -right-1 grid h-9 w-9 place-items-center rounded-full border-2 border-surface bg-primary text-white"><Camera size={18} /></span>
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickPhoto} data-testid="photo-input" />
          <div className="flex gap-2">
            <Button variant="soft" size="sm" icon={<Camera size={16} />} disabled={busy} onClick={() => fileRef.current?.click()}>{busy ? 'Memproses…' : profile.photo ? 'Ganti Foto' : 'Pilih Foto'}</Button>
            {profile.photo && <Button variant="outline" size="sm" className="!text-expense" icon={<Trash2 size={16} />} onClick={removePhoto}>Hapus</Button>}
          </div>
        </div>
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label="Nama panggilan" error={error} htmlFor="p-name"><TextInput id="p-name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Email" htmlFor="p-email" hint="Akan terisi otomatis dari akun Google saat fitur masuk dengan Google tersedia."><TextInput id="p-email" value={profile.email} readOnly className="opacity-70" /></Field>
          <Button type="submit" full>Simpan</Button>
        </form>
      </Card>
    </div>
  )
}
