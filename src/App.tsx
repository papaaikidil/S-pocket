import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { Skeleton } from './components/ui/States'
import HomePage from './pages/HomePage'
import TransactionsPage from './pages/TransactionsPage'
import MorePage from './pages/MorePage'

// Halaman yang lebih jarang dibuka dimuat saat dibutuhkan agar buka-awal cepat di HP.
const ReportsPage = lazy(() => import('./pages/ReportsPage'))
const WalletsPage = lazy(() => import('./pages/WalletsPage').then((m) => ({ default: m.WalletsPage })))
const WalletDetailPage = lazy(() => import('./pages/WalletsPage').then((m) => ({ default: m.WalletDetailPage })))
const CategoriesPage = lazy(() => import('./pages/CategoriesPage'))
const BudgetsPage = lazy(() => import('./pages/BudgetsPage'))
const GoalsPage = lazy(() => import('./pages/GoalsPage').then((m) => ({ default: m.GoalsPage })))
const GoalDetailPage = lazy(() => import('./pages/GoalsPage').then((m) => ({ default: m.GoalDetailPage })))
const DebtsPage = lazy(() => import('./pages/DebtsPage').then((m) => ({ default: m.DebtsPage })))
const DebtDetailPage = lazy(() => import('./pages/DebtsPage').then((m) => ({ default: m.DebtDetailPage })))
const BackupPage = lazy(() => import('./pages/BackupPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const ProfilePage = lazy(() => import('./pages/ProfilePage'))
const LicensePage = lazy(() => import('./pages/LicensePage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))

const Fallback = () => (
  <div className="space-y-3" aria-busy="true" aria-label="Memuat">
    <Skeleton className="h-10 w-48" />
    <Skeleton className="h-40 w-full" />
    <Skeleton className="h-40 w-full" />
  </div>
)

export default function App() {
  return (
    <Suspense fallback={<Fallback />}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="transaksi" element={<TransactionsPage />} />
          <Route path="laporan" element={<ReportsPage />} />
          <Route path="lainnya" element={<MorePage />} />
          <Route path="lainnya/dompet" element={<WalletsPage />} />
          <Route path="lainnya/dompet/:id" element={<WalletDetailPage />} />
          <Route path="lainnya/kategori" element={<CategoriesPage />} />
          <Route path="lainnya/anggaran" element={<BudgetsPage />} />
          <Route path="lainnya/target" element={<GoalsPage />} />
          <Route path="lainnya/target/:id" element={<GoalDetailPage />} />
          <Route path="lainnya/hutang" element={<DebtsPage />} />
          <Route path="lainnya/hutang/:id" element={<DebtDetailPage />} />
          <Route path="lainnya/backup" element={<BackupPage />} />
          <Route path="lainnya/pengaturan" element={<SettingsPage />} />
          <Route path="lainnya/lisensi" element={<LicensePage />} />
          <Route path="lainnya/profil" element={<ProfilePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  )
}
