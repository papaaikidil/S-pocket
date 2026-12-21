import { useEffect, useLayoutEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { ChartNoAxesColumn, House, Menu, Plus, Receipt, type LucideIcon } from 'lucide-react'
import { useUi } from '../../context/UiContext'
import { HOLD_ANIMATION, startAnimationsAfterPaint } from '../../lib/motion'

interface Item { to: string; label: string; icon: LucideIcon; end?: boolean }

const LEFT: Item[] = [
  { to: '/', label: 'Beranda', icon: House, end: true },
  { to: '/transaksi', label: 'Transaksi', icon: Receipt },
]
const RIGHT: Item[] = [
  { to: '/laporan', label: 'Laporan', icon: ChartNoAxesColumn },
  { to: '/lainnya', label: 'Lainnya', icon: Menu },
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
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        `press flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-semibold transition-colors ${isActive ? 'text-accent' : 'text-muted'}`
      }
    >
      {({ isActive }) => (
        <>
          <span className={`grid h-7 w-12 place-items-center rounded-full transition-colors duration-200 ${isActive ? 'bg-peach' : ''}`}>
            <item.icon size={21} strokeWidth={isActive ? 2.4 : 2} />
          </span>
          {item.label}
        </>
      )}
    </NavLink>
  )
}

function BottomNav() {
  const { openAdd } = useUi()
  return (
    <nav
      aria-label="Navigasi utama"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-[var(--nav-bg)] lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto flex h-[68px] max-w-3xl items-center px-2">
        {LEFT.map((i) => <NavItem key={i.to} item={i} />)}
        <div className="flex flex-1 justify-center">
          <button
            aria-label="Tambah transaksi"
            onClick={() => openAdd()}
            className="press -mt-7 grid h-14 w-14 place-items-center rounded-full bg-primary text-white shadow-[0_8px_22px_rgba(141,70,84,0.4)] ring-4 ring-[var(--bg)]"
          >
            <Plus size={28} strokeWidth={2.6} />
          </button>
        </div>
        {RIGHT.map((i) => <NavItem key={i.to} item={i} />)}
      </div>
    </nav>
  )
}

function Sidebar() {
  const { openAdd } = useUi()
  const all = [...LEFT, ...RIGHT]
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
              `press flex min-h-12 items-center gap-3 rounded-2xl px-4 font-semibold transition-colors ${isActive ? 'bg-peach text-accent' : 'text-muted hover:bg-peach/60'}`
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
