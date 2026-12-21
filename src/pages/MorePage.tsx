import { Link } from 'react-router-dom'
import { ChevronRight, CloudUpload, HandCoins, Moon, Bird, Settings, Tags, Target, Wallet, Info, KeyRound } from 'lucide-react'
import { useAppState } from '../hooks/useAppState'
import { usePrefs, type ThemePref } from '../context/PrefsContext'
import { Card } from '../components/ui/Card'
import { ListRow } from '../components/ui/ListRow'
import { Avatar } from '../components/ui/Avatar'
import { license } from '../services/licenseInstance'
import { Segmented } from '../components/ui/Controls'

export const APP_VERSION = '0.1.0'

export default function MorePage() {
  const { profile } = useAppState()
  const { theme, setTheme } = usePrefs()
  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">Lainnya</h1>
      <div className="space-y-4 lg:max-w-2xl">
        <Link to="/lainnya/profil" className="press-card press flex items-center gap-4 rounded-[20px] border border-line bg-surface p-4 shadow-soft">
          <Avatar profile={profile} className="h-16 w-16 text-2xl" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-lg font-bold">{profile.name}</span>
            <span className="block truncate text-sm text-muted">{profile.email || 'Belum ada email'}</span>
          </span>
          <ChevronRight size={20} className="text-muted" />
        </Link>

        <Card className="!p-2">
          <ListRow to="/lainnya/dompet" icon={Wallet} tint="#E58A3F" title="Dompet" subtitle="Kelola dompet dan rekening" />
          <ListRow to="/lainnya/kategori" icon={Tags} tint="#D9A520" title="Kategori" subtitle="Atur kategori pemasukan & pengeluaran" />
          <ListRow to="/lainnya/anggaran" icon={Bird} tint="#E58A3F" title="Anggaran" subtitle="Buat dan kelola anggaran kategori" />
          <ListRow to="/lainnya/hutang" icon={HandCoins} tint="#5B8DEF" title="Hutang Piutang" subtitle="Catat pinjaman dan cicilan" />
          <ListRow to="/lainnya/target" icon={Target} tint="#4E9F6B" title="Target Tabungan" subtitle="Rencanakan tujuan keuanganmu" />
        </Card>

        <Card className="!p-2">
          <ListRow to="/lainnya/backup" icon={CloudUpload} tint="#5B8DEF" title="Backup Google Drive" subtitle="Cadangkan dan pulihkan data" />
        </Card>

        <Card className="!p-2">
          {license.enforced && <ListRow to="/lainnya/lisensi" icon={KeyRound} tint="#8D4654" title="Lisensi" subtitle="Status, perpanjang, pindah perangkat" />}
          <ListRow to="/lainnya/pengaturan" icon={Settings} tint="#93878A" title="Pengaturan" subtitle="Aplikasi, keamanan, dan lainnya" />
          <div className="flex items-center gap-3 px-3 py-2.5">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#D9A52026] text-[#D9A520]"><Moon size={22} /></span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Tema</p>
              <div className="mt-2">
                <Segmented<ThemePref> label="Tema aplikasi" value={theme} onChange={setTheme} options={[{ value: 'light', label: 'Terang' }, { value: 'dark', label: 'Gelap' }, { value: 'system', label: 'Sistem' }]} />
              </div>
            </div>
          </div>
        </Card>

        <Card className="!p-2">
          <ListRow icon={Info} tint="#93878A" title="Tentang S-pocket" chevron={false} trailing={<span className="text-sm text-muted">v{APP_VERSION}</span>} />
        </Card>
      </div>
    </div>
  )
}
