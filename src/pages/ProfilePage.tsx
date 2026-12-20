import { useState } from 'react'
import { useAppState } from '../hooks/useAppState'
import { repository } from '../services/repository'
import { useToast } from '../context/ToastContext'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Field, TextInput } from '../components/ui/Controls'

export default function ProfilePage() {
  const { profile } = useAppState()
  const toast = useToast()
  const [name, setName] = useState(profile.name)
  const [error, setError] = useState('')
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    try { repository.updateProfile({ name }); setError(''); toast('Profil disimpan.') }
    catch (err) { setError(err instanceof Error ? err.message : 'Gagal menyimpan.') }
  }
  return (
    <div>
      <PageHeader title="Profil" back="/lainnya" />
      <Card className="lg:max-w-xl">
        <div className="mb-5 flex justify-center">
          <span className="grid h-20 w-20 place-items-center rounded-full bg-gradient-to-br from-primary-soft to-primary text-3xl font-bold text-white">{name.trim().charAt(0).toUpperCase() || 'S'}</span>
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
