import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Bell, ChevronRight, Copy, Menu, Palette, Settings, X } from 'lucide-react'
import { Brand } from '@/components/Brand'
import { Avatar } from '@/components/Avatar'
import { cn } from '@/lib/cn'
import { type Health } from '@/lib/api'
import { allNavItems, navGroups, type NavItem } from './nav'

const SAMPLE_ACCOUNT_NUMBER = '210****118'

export function AppShell() {
  const location = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [renderedPath, setRenderedPath] = useState(location.pathname)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  // Close the drawer when a link navigates, without an effect that cascades renders.
  if (renderedPath !== location.pathname) {
    setRenderedPath(location.pathname)
    setDrawerOpen(false)
  }

  useEffect(() => {
    if (!drawerOpen) return
    closeButtonRef.current?.focus()
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false)
        menuButtonRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = ''
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [drawerOpen])

  const current = allNavItems.find(
    (item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`),
  )
  const pageTitle = location.pathname === '/design' ? 'Design system' : (current?.label ?? 'Dashboard')

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>

      <div className="flex min-h-dvh">
        <aside className="sticky top-0 hidden h-dvh w-[264px] shrink-0 flex-col border-r border-line bg-paper-deep/40 px-3.5 py-5 lg:flex">
          <Link to="/dashboard" className="px-2" aria-label="PaySplit home">
            <Brand />
          </Link>
          <SalaryAccountCard />
          <SidebarNav />
          <SidebarFooter />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-paper/85 px-4 backdrop-blur-md sm:px-6 lg:px-10">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="grid size-9 place-items-center rounded-lg text-ink-soft hover:bg-ink/5 lg:hidden"
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>

            <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-xs sm:flex">
              <span className="font-medium text-muted">Workspace</span>
              <ChevronRight className="size-3.5 text-line-strong" aria-hidden="true" />
              <span className="font-semibold text-ink">{pageTitle}</span>
            </nav>

            <Link to="/dashboard" className="sm:hidden" aria-label="PaySplit dashboard">
              <Brand compact />
            </Link>

            <div className="ml-auto flex items-center gap-1.5 sm:gap-2.5">
              <ApiStatus />
              <button
                type="button"
                className="relative grid size-9 place-items-center rounded-lg text-ink-soft hover:bg-ink/5"
                aria-label="Notifications (none yet)"
              >
                <Bell className="size-[1.1rem]" aria-hidden="true" />
                <span className="absolute right-2 top-2 size-1.5 rounded-full bg-accent" />
              </button>
              <div className="hidden h-6 w-px bg-line sm:block" />
              <Link
                to="/settings"
                className="flex items-center gap-2.5 rounded-xl p-1 pr-2 hover:bg-ink/5"
                aria-label="Open settings for Ada Okafor"
              >
                <Avatar name="Ada Okafor" />
                <span className="hidden text-left leading-tight xl:block">
                  <span className="block text-xs font-bold text-ink">Ada Okafor</span>
                  <span className="block text-2xs text-muted">Preview account</span>
                </span>
              </Link>
            </div>
          </header>

          <main
            id="main"
            tabIndex={-1}
            className="mx-auto w-full max-w-[1180px] flex-1 px-4 py-6 outline-none sm:px-6 lg:px-10 lg:py-9"
          >
            <Outlet />
          </main>

          <footer className="mx-auto flex w-full max-w-[1180px] items-center justify-between gap-4 px-4 pb-6 text-2xs text-muted sm:px-6 lg:px-10">
            <span>PaySplit · Foundation build · Sample data is labelled</span>
            <Link to="/design" className="inline-flex items-center gap-1.5 font-semibold hover:text-ink">
              <Palette className="size-3.5" aria-hidden="true" />
              Design system
            </Link>
          </footer>
        </div>
      </div>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-ink/45 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="absolute inset-y-0 left-0 flex w-[min(300px,86vw)] flex-col border-r border-line bg-paper px-3.5 py-5 shadow-pop"
          >
            <div className="flex items-center justify-between px-2">
              <Brand />
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="grid size-8 place-items-center rounded-lg text-muted hover:bg-ink/5 hover:text-ink"
                aria-label="Close navigation menu"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
            <SalaryAccountCard />
            <SidebarNav />
            <SidebarFooter />
          </div>
        </div>
      )}
    </div>
  )
}

function SalaryAccountCard() {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(SAMPLE_ACCOUNT_NUMBER.replace(/\*/g, '0'))
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="mt-5 overflow-hidden rounded-2xl bg-brand p-4 text-white shadow-[0_18px_32px_-24px_rgb(10_68_52/0.9)] salary-card-bg">
      <div className="flex items-center justify-between gap-2">
        <span className="text-2xs font-bold uppercase tracking-[0.14em] text-white/60">
          Salary account
        </span>
        <span className="rounded-full bg-white/12 px-2 py-0.5 text-2xs font-semibold text-white/80">
          Preview
        </span>
      </div>
      <p className="mt-3 font-display text-[1.7rem] leading-none tracking-[0.01em]">₦1,250,000</p>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="tabular text-xs text-white/65">{SAMPLE_ACCOUNT_NUMBER} · Wema</span>
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-2xs font-semibold text-white/75 hover:bg-white/10 hover:text-white"
          aria-label={copied ? 'Account number copied' : 'Copy account number'}
        >
          <Copy className="size-3" aria-hidden="true" />
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </div>
  )
}

function SidebarNav() {
  return (
    <nav aria-label="Main navigation" className="mt-5 flex-1 overflow-y-auto no-scrollbar">
      {navGroups.map((group) => (
        <div key={group.label} className="mb-5">
          <p className="mb-1.5 px-3 text-2xs font-bold uppercase tracking-[0.14em] text-muted/80">
            {group.label}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => (
              <li key={item.to}>
                <SidebarLink item={item} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

function SidebarLink({ item }: { item: NavItem }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      className={({ isActive }) =>
        cn(
          'group flex items-center gap-3 rounded-xl px-3 py-2 text-[0.8125rem] font-semibold transition-colors',
          isActive
            ? 'bg-brand text-white shadow-[0_8px_18px_-14px_rgb(14_92_70/0.9)]'
            : 'text-ink-soft hover:bg-ink/5 hover:text-ink',
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon
            className={cn('size-[1.05rem] shrink-0', isActive ? 'text-white' : 'text-muted')}
            aria-hidden="true"
          />
          <span className="truncate">{item.label}</span>
          {item.phase && !isActive && (
            <span className="ml-auto text-2xs font-medium text-muted/60">{item.phase}</span>
          )}
        </>
      )}
    </NavLink>
  )
}

function SidebarFooter() {
  return (
    <div className="mt-auto border-t border-line/80 pt-3">
      <Link
        to="/design"
        className="flex items-center gap-3 rounded-xl px-3 py-2 text-[0.8125rem] font-semibold text-ink-soft hover:bg-ink/5 hover:text-ink"
      >
        <Palette className="size-[1.05rem] text-muted" aria-hidden="true" />
        Design system
      </Link>
      <div className="mt-2 flex items-center gap-2.5 rounded-xl px-2 py-2">
        <Avatar name="Ada Okafor" />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-xs font-bold text-ink">Ada Okafor</p>
          <p className="truncate text-2xs text-muted">ada@example.com</p>
        </div>
        <Link
          to="/settings"
          className="grid size-7 place-items-center rounded-lg text-muted hover:bg-ink/5 hover:text-ink"
          aria-label="Settings"
        >
          <Settings className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  )
}

function ApiStatus() {
  const { data, isError, isLoading } = useQuery<Health>({
    queryKey: ['health'],
    queryFn: async () => {
      const response = await fetch('/healthz')
      if (!response.ok) throw new Error('API unavailable')
      return response.json() as Promise<Health>
    },
    refetchInterval: 30_000,
    retry: false,
    staleTime: 10_000,
  })

  const state = isLoading ? 'checking' : isError ? 'offline' : 'online'
  const label =
    state === 'online'
      ? `API online${data?.version ? ` · ${data.version}` : ''}`
      : state === 'offline'
        ? 'API offline'
        : 'Checking API'

  return (
    <span
      className="hidden items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-2xs font-semibold text-muted sm:inline-flex"
      title={label}
    >
      <span
        className={cn(
          'size-1.5 rounded-full',
          state === 'online' && 'bg-success',
          state === 'offline' && 'bg-danger',
          state === 'checking' && 'animate-pulse bg-warning',
        )}
        aria-hidden="true"
      />
      <span className="sr-only">{label}</span>
      <span aria-hidden="true">{state === 'online' ? 'API online' : state === 'offline' ? 'API offline' : 'Checking'}</span>
    </span>
  )
}

