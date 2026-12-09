import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, Menu, Search, X } from 'lucide-react'
import { cn } from '@/lib/cn'

const secondaryTabs = [
  { label: 'Transactions', to: '/transactions' },
  { label: 'Destination', to: '/beneficiaries' },
  { label: 'Split Rules', to: '/rules' },
]

const notifications = [
  'Split ₦47,500 to Emergency wallet account Lorem Ipsum is simply dummy.',
  'Salary of ₦850,000 was received in your salary account.',
  'Rent 2027 rule is ready for the next salary run.',
]

export function PaysplitMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-6', className)} aria-hidden="true">
      <path d="M10 1.5h12l8.5 8.5v12L22 30.5H10L1.5 22V10z" fill="#33A7F5" />
      <path d="M2 30L30 2" stroke="white" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  )
}

export function TopNav() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)

  return (
    <header className="relative z-30 border-b border-ps-line bg-white">
      <div className="relative mx-auto flex h-[66px] max-w-[1440px] items-center justify-between px-5 lg:px-9">
        <Link to="/dashboard" className="flex items-center gap-2.5" aria-label="Paysplit dashboard">
          <PaysplitMark className="size-[26px]" />
          <span className="text-[19px] font-bold tracking-[-0.03em] text-ps-ink">Paysplit</span>
        </Link>

        <nav className="absolute left-[calc(50%+6px)] hidden h-full -translate-x-1/2 items-center md:flex" aria-label="Main">
          <Link
            to="/dashboard"
            aria-current="page"
            className="relative flex h-[66px] w-[99px] items-center justify-center text-[15px] font-semibold text-ps-ink"
          >
            Dashboard
            <span className="absolute inset-x-0 bottom-0 h-[3px] bg-ps-blue" />
          </Link>
          <div className="flex h-[36px] items-center border border-ps-line">
            {secondaryTabs.map((tab) => (
              <Link
                key={tab.to}
                to={tab.to}
                className="flex h-full items-center border-r border-ps-line px-3 text-[15px] text-[#464646] transition-colors last:border-r-0 hover:bg-[#F9F9F9] hover:text-ps-ink"
              >
                {tab.label}
              </Link>
            ))}
          </div>
        </nav>

        <div className="flex items-center gap-3">
          <Link
            to="/transactions"
            aria-label="Search transactions"
            className="grid size-10 place-items-center rounded-[10px] bg-[#F1F1F1] text-ps-ink transition-colors hover:bg-[#E8E8E8]"
          >
            <Search className="size-[17px]" aria-hidden="true" />
          </Link>

          <div className="relative">
            <button
              type="button"
              onClick={() => setNotificationsOpen((open) => !open)}
              aria-label="Notifications"
              aria-expanded={notificationsOpen}
              className="grid size-10 place-items-center rounded-[10px] bg-[#F1F1F1] text-ps-ink transition-colors hover:bg-[#E8E8E8]"
            >
              <Bell className="size-[17px]" aria-hidden="true" />
            </button>
            {notificationsOpen && (
              <div className="absolute right-0 top-[48px] w-[310px] rounded-xl border border-ps-line bg-white p-2 shadow-[0_18px_40px_-20px_rgba(23,25,24,0.3)]">
                {notifications.map((notification) => (
                  <Link
                    key={notification}
                    to="/transactions"
                    onClick={() => setNotificationsOpen(false)}
                    className="flex gap-2.5 rounded-lg px-3 py-2.5 text-[12px] leading-relaxed text-ps-gray hover:bg-[#F9F9F9] hover:text-ps-ink"
                  >
                    <Bell className="mt-0.5 size-3.5 shrink-0 text-ps-blue" aria-hidden="true" />
                    {notification}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <img
              src="/avatar-paul.jpg"
              alt=""
              className="size-8 rounded-full object-cover ring-1 ring-black/5"
            />
            <span className="hidden text-[15px] font-medium text-ps-ink sm:block">Paul</span>
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            className="grid size-10 place-items-center rounded-[10px] bg-[#F1F1F1] text-ps-ink md:hidden"
            aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav className="absolute inset-x-0 top-full border-b border-ps-line bg-white px-5 py-3 shadow-[0_18px_30px_-24px_rgba(23,25,24,0.35)] md:hidden">
          <Link
            to="/dashboard"
            onClick={() => setMenuOpen(false)}
            className="block rounded-lg bg-ps-mint px-3 py-2.5 text-sm font-semibold text-ps-ink"
          >
            Dashboard
          </Link>
          {secondaryTabs.map((tab) => (
            <Link
              key={tab.to}
              to={tab.to}
              onClick={() => setMenuOpen(false)}
              className="mt-0.5 block rounded-lg px-3 py-2.5 text-sm text-ps-gray hover:bg-[#F9F9F9]"
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  )
}
