import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeftRight, ChartNoAxesColumn, HandCoins, House, Menu, PiggyBank, Plus, Receipt, Wallet, type LucideIcon } from 'lucide-react'
import { useAppState } from '../../hooks/useAppState'
import { useUi } from '../../context/UiContext'
import { HOLD_ANIMATION, startAnimationsAfterPaint } from '../../lib/motion'

interface Item { to: string; label: string; icon: LucideIcon; end?: boolean; match?: (pathname: string) => boolean }

const ITEMS: Item[] = [
  { to: '/', label: 'Beranda', icon: House, end: true },
  { to: '/transaksi', label: 'Transaksi', icon: Receipt },
  { to: '/lainnya/dompet', label: 'Dompet', icon: Wallet, match: (p) => p.startsWith('/lainnya/dompet') },
  { to: '/laporan', label: 'Laporan', icon: ChartNoAxesColumn },
  // "Lainnya" aktif untuk semua sub-halamannya, kecuali Dompet yang punya tombol sendiri.
  { to: '/lainnya', label: 'Lainnya', icon: Menu, match: (p) => p.startsWith('/lainnya') && !p.startsWith('/lainnya/dompet') },
]

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-9 w-9 rounded-xl" />
      <span className="text-xl font-extrabold tracking-tight text-accent">S-pocket</span>
    </div>
  )
}

function NavItem({ item }: { item: Item }) {
  const { pathname } = useLocation()
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        `press flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-semibold transition-colors ${(item.match ? item.match(pathname) : isActive) ? 'text-accent' : 'text-muted'}`
      }
    >
      {({ isActive: routeActive }) => {
        const isActive = item.match ? item.match(pathname) : routeActive
        return (
        <>
          <span className={`grid h-7 w-12 place-items-center rounded-full transition-colors duration-200 ${isActive ? 'bg-peach' : ''}`}>
            <item.icon size={21} strokeWidth={isActive ? 2.4 : 2} />
          </span>
          {item.label}
        </>
        )
      }}
    </NavLink>
  )
}

/** Tombol + melayang: membuka pilihan apa yang mau dicatat. */
function AddMenu() {
  const { openAdd } = useUi()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const s = useAppState()
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const choose = (fn: () => void) => () => { setOpen(false); fn() }
  const saving = () => {
    if (s.goals.length === 1) navigate(`/lainnya/target/${s.goals[0]!.id}?tambah=1`)
    else navigate(s.goals.length ? '/lainnya/target?pilih=1' : '/lainnya/target')
  }
  const items: Array<{ label: string; icon: LucideIcon; run: () => void }> = [
    { label: 'Transfer antar dompet', icon: ArrowLeftRight, run: () => openAdd('transfer') },
    { label: 'Hutang piutang', icon: HandCoins, run: () => navigate('/lainnya/hutang?tambah=1') },
    { label: 'Menabung', icon: PiggyBank, run: saving },
    { label: 'Transaksi', icon: Receipt, run: () => openAdd() },
  ]
  return (
    <div className="lg:hidden">
      {open && <div className="fixed inset-0 z-40 bg-[var(--overlay)] anim-overlay-in" onClick={() => setOpen(false)} aria-hidden />}
      {open && (
        <div role="menu" aria-label="Tambah" className="fixed right-4 z-40 flex flex-col items-end gap-3" style={{ bottom: 'calc(68px + env(safe-area-inset-bottom) + 16px + 56px + 14px)' }}>
          {items.map((it) => (
            <button key={it.label} role="menuitem" onClick={choose(it.run)} className="press flex items-center gap-3 rounded-full bg-surface py-2 pl-5 pr-2 font-semibold shadow-[0_6px_18px_rgba(48,39,42,0.18)]">
              {it.label}
              <span className="grid h-10 w-10 place-items-center rounded-full bg-peach text-accent"><it.icon size={20} /></span>
            </button>
          ))}
        </div>
      )}
      <button
        aria-label={open ? 'Tutup menu tambah' : 'Tambah'}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="press fixed right-4 z-40 grid h-14 w-14 place-items-center rounded-full bg-primary text-white shadow-[0_8px_22px_rgba(141,70,84,0.4)]"
        style={{ bottom: 'calc(68px + env(safe-area-inset-bottom) + 16px)' }}
      >
        <Plus size={28} strokeWidth={2.6} className={`transition-transform duration-200 ${open ? 'rotate-45' : ''}`} />
      </button>
    </div>
  )
}

function BottomNav() {
  return (
    <>
      <nav
        aria-label="Navigasi utama"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-[var(--nav-bg)] lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto flex h-[68px] max-w-3xl items-center px-2">
          {ITEMS.map((i) => <NavItem key={i.to} item={i} />)}
        </div>
      </nav>
      <AddMenu />
    </>
  )
}

function Sidebar() {
  const { openAdd } = useUi()
  const { pathname } = useLocation()
  const all = ITEMS
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-surface px-4 py-6 lg:flex">
      <div className="px-2"><Logo /></div>
      <button
        onClick={() => openAdd()}
        className="press mt-7 flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-primary font-semibold text-white shadow-[0_6px_16px_rgba(141,70,84,0.25)]"
      >
        <Plus size={20} strokeWidth={2.6} /> Tambah Transaksi
      </button>
      <nav aria-label="Navigasi utama" className="mt-6 flex flex-col gap-1">
        {all.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `press flex min-h-12 items-center gap-3 rounded-2xl px-4 font-semibold transition-colors ${(item.match ? item.match(pathname) : isActive) ? 'bg-peach text-accent' : 'text-muted hover:bg-peach/60'}`
            }
          >
            <item.icon size={20} /> {item.label}
          </NavLink>
        ))}
      </nav>
    </aside>
  )
}

/** Halaman utama (tab) hanya fade; halaman yang "masuk lebih dalam" sedikit slide dari kanan. Navigasi tidak ikut beranimasi. */
function PageTransition() {
  const { pathname } = useLocation()
  const deep = pathname.split('/').filter(Boolean).length > 1
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  // Animasi halaman baru dimulai setelah halamannya selesai dirender dan digambar, bukan bersamaan dengan render berat.
  useLayoutEffect(() => startAnimationsAfterPaint(ref.current), [pathname])
  return (
    <div ref={ref} key={pathname} style={HOLD_ANIMATION} className={deep ? 'anim-page-slide' : 'anim-page-fade'}>
      <Outlet />
    </div>
  )
}

export function AppShell() {
  return (
    <div className="min-h-dvh">
      <Sidebar />
      <div className="lg:pl-64">
        <main className="mx-auto w-full max-w-3xl px-4 pb-[calc(112px+env(safe-area-inset-bottom))] pt-[max(env(safe-area-inset-top),16px)] md:px-6 lg:max-w-5xl lg:px-10 lg:pb-12 lg:pt-8">
          <PageTransition />
        </main>
      </div>
      <BottomNav />
    </div>
  )
}
