import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { Skeleton } from './components/ui/States'
import HomePage from './pages/HomePage'
import TransactionsPage from './pages/TransactionsPage'
import MorePage from './pages/MorePage'

// Halaman yang lebih jarang dibuka dimuat saat dibutuhkan agar buka-awal cepat di HP.
const loadReportsPage = () => import('./pages/ReportsPage')
const ReportsPage = lazy(loadReportsPage)
const loadWalletsPage = () => import('./pages/WalletsPage').then((m) => ({ default: m.WalletsPage }))
const WalletsPage = lazy(loadWalletsPage)
const loadWalletDetailPage = () => import('./pages/WalletsPage').then((m) => ({ default: m.WalletDetailPage }))
const WalletDetailPage = lazy(loadWalletDetailPage)
const loadCategoriesPage = () => import('./pages/CategoriesPage')
const CategoriesPage = lazy(loadCategoriesPage)
const loadBudgetsPage = () => import('./pages/BudgetsPage')
const BudgetsPage = lazy(loadBudgetsPage)
const loadGoalsPage = () => import('./pages/GoalsPage').then((m) => ({ default: m.GoalsPage }))
const GoalsPage = lazy(loadGoalsPage)
const loadGoalDetailPage = () => import('./pages/GoalsPage').then((m) => ({ default: m.GoalDetailPage }))
const GoalDetailPage = lazy(loadGoalDetailPage)
const loadDebtsPage = () => import('./pages/DebtsPage').then((m) => ({ default: m.DebtsPage }))
const DebtsPage = lazy(loadDebtsPage)
const loadDebtDetailPage = () => import('./pages/DebtsPage').then((m) => ({ default: m.DebtDetailPage }))
const DebtDetailPage = lazy(loadDebtDetailPage)
const loadBackupPage = () => import('./pages/BackupPage')
const BackupPage = lazy(loadBackupPage)
const loadSettingsPage = () => import('./pages/SettingsPage')
const SettingsPage = lazy(loadSettingsPage)
const loadProfilePage = () => import('./pages/ProfilePage')
const ProfilePage = lazy(loadProfilePage)
const loadLicensePage = () => import('./pages/LicensePage')
const LicensePage = lazy(loadLicensePage)
const loadNotFoundPage = () => import('./pages/NotFoundPage')
const NotFoundPage = lazy(loadNotFoundPage)

/** Muat semua halaman lain saat peramban sedang senggang, sehingga berpindah halaman tidak menunggu unduhan/penguraian kode. */
const preloadPages = [loadReportsPage, loadWalletsPage, loadWalletDetailPage, loadCategoriesPage, loadBudgetsPage, loadGoalsPage, loadGoalDetailPage, loadDebtsPage, loadDebtDetailPage, loadBackupPage, loadSettingsPage, loadProfilePage, loadLicensePage, loadNotFoundPage]
function useIdlePreload() {
  useEffect(() => {
    const run = () => preloadPages.forEach((l) => void l().catch(() => undefined))
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
    if (w.requestIdleCallback) { const id = w.requestIdleCallback(run, { timeout: 4000 }); return () => (window as unknown as { cancelIdleCallback: (n: number) => void }).cancelIdleCallback(id) }
    const t = setTimeout(run, 2500)
    return () => clearTimeout(t)
  }, [])
}

const Fallback = () => (
  <div className="space-y-3" aria-busy="true" aria-label="Memuat">
    <Skeleton className="h-10 w-48" />
    <Skeleton className="h-40 w-full" />
    <Skeleton className="h-40 w-full" />
  </div>
)

export default function App() {
  useIdlePreload()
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
