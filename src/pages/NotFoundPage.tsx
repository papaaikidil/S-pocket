import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { EmptyState } from '../components/ui/States'
import { Button } from '../components/ui/Button'

export default function NotFoundPage() {
  return <EmptyState icon={Compass} title="Halaman tidak ditemukan" text="Alamat yang kamu buka tidak ada." action={<Link to="/"><Button>Kembali ke Beranda</Button></Link>} />
}
