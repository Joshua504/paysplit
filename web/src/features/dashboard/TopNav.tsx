import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, ChevronDown, LogOut, Menu, Search, ShieldCheck, X } from 'lucide-react'
import { PaysplitMark } from '@/components/Brand'
import { logout } from '@/features/auth/api'
import { useMe } from '@/features/auth/useSession'

const notifications = [
  'Split ₦47,500 to Emergency wallet account Lorem Ipsum is simply dummy.',
  'Salary of ₦850,000 was received in your salary account.',
  'Rent 2027 rule is ready for the next salary run.',
]

export function TopNav({ mode = 'app', active = 'Dashboard' }: { mode?: 'app' | 'kyc'; active?: string }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const { data: user } = useMe()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.clear()
      navigate('/login', { replace: true })
    },
  })

  const tabs =
    mode === 'kyc'
      ? [
          { label: 'Transactions', to: '/transactions' },
          { label: 'My Wallet', to: '/wallets' },
          { label: 'Split Rules', to: '/rules' },
        ]
      : [
          { label: 'Transactions', to: '/transactions' },
          { label: 'Destination', to: '/beneficiaries' },
          { label: 'Split Rules', to: '/rules' },
        ]

  const headerHeight = mode === 'kyc' ? 'h-[72px]' : 'h-[66px]'

  const searchButton = (
    <Link
      to="/transactions"
      aria-label="Search transactions"
      className="grid size-10 place-items-center rounded-[10px] bg-[#F1F1F1] text-ps-ink transition-colors hover:bg-[#E8E8E8]"
    >
      <Search className="size-[17px]" aria-hidden="true" />
    </Link>
  )

  const bellButton = (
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
  )

  return (
    <header className="relative z-30 border-b border-ps-line bg-white">
      <div className={`relative mx-auto flex ${headerHeight} max-w-[1440px] items-center justify-between px-5 lg:px-9`}>
        <Link to="/dashboard" className="flex items-center gap-2.5" aria-label="Paysplit dashboard">
          <PaysplitMark className="size-[26px]" />
          <span className="text-[19px] font-bold tracking-[-0.03em] text-ps-ink">Paysplit</span>
        </Link>

        <nav
          className="absolute left-[calc(50%+6px)] hidden h-full -translate-x-1/2 items-center md:flex"
          aria-label="Main"
        >
          <Link
            to="/dashboard"
            aria-current={active === 'Dashboard' ? 'page' : undefined}
            className="relative flex h-full w-[99px] items-center justify-center text-[15px] font-semibold text-ps-ink"
          >
            Dashboard
            {active === 'Dashboard' && <span className="absolute inset-x-0 bottom-0 h-[3px] bg-ps-blue" />}
          </Link>
          <div className="flex h-[36px] items-center border border-ps-line">
            {tabs.map((tab) => (
              <Link
                key={tab.to}
                to={tab.to}
                aria-current={active === tab.label ? 'page' : undefined}
                className={
                  active === tab.label
                    ? 'relative flex h-full items-center border-r border-ps-line bg-white px-3 text-[15px] font-semibold text-ps-ink last:border-r-0'
                    : 'flex h-full items-center border-r border-ps-line px-3 text-[15px] text-[#464646] transition-colors last:border-r-0 hover:bg-[#F9F9F9] hover:text-ps-ink'
                }
              >
                {tab.label}
                {active === tab.label && <span className="absolute inset-x-0 bottom-[-3px] h-[3px] bg-ps-blue" />}
              </Link>
            ))}
          </div>
        </nav>

        <div className="flex items-center gap-3">
          {mode === 'kyc' ? (
            <>
              {bellButton}
              {searchButton}
            </>
          ) : (
            <>
              {searchButton}
              {bellButton}
            </>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setUserMenuOpen((open) => !open)}
              aria-expanded={userMenuOpen}
              aria-label="Account menu"
              className="flex items-center gap-2.5 rounded-lg py-1 pl-1 pr-1.5 hover:bg-[#F7F8FA]"
            >
              <img
                src="/avatar-paul.jpg"
                alt=""
                className="size-8 rounded-full object-cover ring-1 ring-black/5"
              />
              <span className="hidden text-[15px] font-medium text-ps-ink sm:block">
                {user?.first_name ?? 'Paul'}
              </span>
              <ChevronDown className="hidden size-3.5 text-ps-gray sm:block" aria-hidden="true" />
            </button>
            {userMenuOpen && (
              <div className="absolute right-0 top-[48px] w-[230px] rounded-xl border border-ps-line bg-white p-2 shadow-[0_18px_40px_-20px_rgba(23,25,24,0.3)]">
                <div className="border-b border-ps-line px-3 py-2">
                  <p className="truncate text-[12px] font-semibold text-ps-ink">
                    {user ? `${user.first_name} ${user.last_name}` : 'Paysplit account'}
                  </p>
                  <p className="truncate text-[11px] text-ps-gray">{user?.email}</p>
                </div>
                <Link
                  to={user?.kyc_status === 'approved' ? '/settings' : '/onboarding'}
                  onClick={() => setUserMenuOpen(false)}
                  className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-[12px] text-ps-ink hover:bg-[#F7F8FA]"
                >
                  <ShieldCheck className="size-4 text-ps-blue" aria-hidden="true" />
                  {user?.kyc_status === 'approved' ? 'Profile & settings' : 'Finish verification'}
                </Link>
                <button
                  type="button"
                  onClick={() => logoutMutation.mutate()}
                  disabled={logoutMutation.isPending}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[12px] text-[#C94830] hover:bg-[#FFEDE8] disabled:opacity-60"
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  {logoutMutation.isPending ? 'Signing out…' : 'Log out'}
                </button>
              </div>
            )}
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
          {tabs.map((tab) => (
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
