import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, Check, CheckCheck, Copy, Menu, Search, X } from 'lucide-react'
import { PaysplitMark } from '@/components/Brand'
import { logout } from '@/features/auth/api'
import { useMe } from '@/features/auth/useSession'
import { getSalaryAccount } from '@/features/destinations/api'
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
} from '@/features/settings/api'

function notificationRoute(type: string) {
  if (type.startsWith('kyc_')) return '/onboarding'
  if (type.startsWith('transfer_')) return '/splits'
  return '/transactions'
}

export function TopNav({ mode = 'app', active = 'Dashboard' }: { mode?: 'app' | 'kyc'; active?: string }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [accountCopied, setAccountCopied] = useState(false)
  const { data: user } = useMe()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const notificationsQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: listNotifications,
    enabled: Boolean(user),
    staleTime: 20_000,
  })
  const salaryAccountQuery = useQuery({
    queryKey: ['salary-account'],
    queryFn: getSalaryAccount,
    enabled: userMenuOpen,
  })
  const salaryAccount = salaryAccountQuery.data?.salary_account
  const notifications = notificationsQuery.data?.notifications ?? []
  const unreadCount = notifications.filter((n) => !n.read_at).length

  const markReadMutation = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    },
  })

  const markAllMutation = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    },
  })

  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.clear()
      navigate('/login', { replace: true })
    },
  })

  useEffect(() => {
    if (!userMenuOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setUserMenuOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [userMenuOpen])

  const copyAccountNumber = async () => {
    if (!salaryAccount?.account_number) return
    try {
      await navigator.clipboard.writeText(salaryAccount.account_number)
      setAccountCopied(true)
      window.setTimeout(() => setAccountCopied(false), 1600)
    } catch {
      setAccountCopied(false)
    }
  }

  const tabs =
    mode === 'kyc'
      ? [
          { label: 'Transactions', to: '/transactions' },
          { label: 'My Wallet', to: '/wallets' },
          { label: 'Split Rules', to: '/rules' },
        ]
      : [
          { label: 'Transactions', to: '/transactions' },
          { label: 'Destination', to: '/wallets' },
          { label: 'Split Rules', to: '/rules' },
        ]

  const headerHeight = mode === 'kyc' ? 'h-[72px]' : 'h-[60px]'

  const searchButton = (
    <Link
      to="/transactions"
      aria-label="Search transactions"
      className="grid size-10 place-items-center rounded-[12px] border border-ps-line bg-white text-ps-ink transition-colors hover:bg-[#F9F9F9]"
    >
      <Search className="size-[17px]" aria-hidden="true" />
    </Link>
  )

  const openNotification = (item: NotificationItem) => {
    if (!item.read_at) {
      markReadMutation.mutate(item.id)
    }
    setNotificationsOpen(false)
    navigate(notificationRoute(item.type))
  }

  const bellButton = (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setUserMenuOpen(false)
          setNotificationsOpen((open) => !open)
        }}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-expanded={notificationsOpen}
        className="relative grid size-10 place-items-center rounded-[12px] border border-ps-line bg-white text-ps-ink transition-colors hover:bg-[#F9F9F9]"
      >
        <Bell className="size-[17px]" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute right-2 top-2 size-2 rounded-full bg-[#33A7F5] ring-2 ring-[#F1F1F1]" />
        )}
      </button>
      {notificationsOpen && (
        <div className="absolute right-0 top-[48px] w-[330px] rounded-xl border border-ps-line bg-white p-2 shadow-[0_18px_40px_-20px_rgba(23,25,24,0.3)]">
          <div className="flex items-center justify-between border-b border-ps-line px-3 py-2">
            <span className="text-[12px] font-semibold text-ps-ink">
              Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllMutation.mutate()}
                disabled={markAllMutation.isPending}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#33A7F5] hover:underline disabled:opacity-60"
              >
                <CheckCheck className="size-3.5" aria-hidden="true" />
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-[320px] overflow-y-auto py-1">
            {notificationsQuery.isLoading ? (
              <p className="px-3 py-4 text-center text-[12px] text-ps-gray">Loading notifications…</p>
            ) : notificationsQuery.isError ? (
              <p className="px-3 py-4 text-center text-[12px] text-[#C94830]">Could not load notifications.</p>
            ) : notifications.length === 0 ? (
              <p className="px-3 py-4 text-center text-[12px] text-ps-gray">No notifications yet.</p>
            ) : (
              notifications.slice(0, 8).map((notification) => (
                <button
                  key={notification.id}
                  type="button"
                  onClick={() => openNotification(notification)}
                  className="flex w-full gap-2.5 rounded-lg px-3 py-2.5 text-left text-[12px] leading-relaxed text-ps-gray hover:bg-[#F9F9F9] hover:text-ps-ink"
                >
                  <span
                    className={`mt-1.5 size-2 shrink-0 rounded-full ${
                      notification.read_at ? 'bg-[#D0D5DD]' : 'bg-[#33A7F5]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ps-ink">{notification.title}</span>
                    <span className="block text-[11px] text-ps-gray">{notification.body}</span>
                  </span>
                </button>
              ))
            )}
          </div>
          <div className="border-t border-ps-line px-3 pt-2 pb-1">
            <Link
              to="/settings"
              onClick={() => setNotificationsOpen(false)}
              className="block text-center text-[11px] font-medium text-[#33A7F5] hover:underline"
            >
              Notification preferences
            </Link>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <>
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
          <div className="flex h-full items-center">
            {tabs.map((tab) => (
              <Link
                key={tab.to}
                to={tab.to}
                aria-current={active === tab.label ? 'page' : undefined}
                className={
                  active === tab.label
                    ? 'relative flex h-full items-center px-3 text-[15px] font-semibold text-ps-ink'
                    : 'flex h-full items-center px-3 text-[15px] text-[#171918] transition-colors hover:text-ps-blue'
                }
              >
                {tab.label}
                {active === tab.label && <span className="absolute inset-x-0 bottom-0 h-[3px] bg-ps-blue" />}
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
              onClick={() => {
                setNotificationsOpen(false)
                setUserMenuOpen((open) => !open)
              }}
              aria-expanded={userMenuOpen}
              aria-label="Account menu"
              className="flex h-10 items-center gap-2 rounded-[12px] border border-ps-line bg-white px-3 transition-colors hover:bg-[#F9F9F9]"
            >
              <img
                src="/avatar-paul.jpg"
                alt=""
                className="size-5 rounded-full object-cover ring-1 ring-black/5"
              />
              <span className="hidden text-[15px] font-medium text-ps-ink sm:block">
                {user?.first_name ?? 'Paul'}
              </span>
            </button>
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
          <Link
            to="/settings"
            onClick={() => setMenuOpen(false)}
            className="mt-0.5 block rounded-lg px-3 py-2.5 text-sm text-ps-gray hover:bg-[#F9F9F9]"
          >
            Settings
          </Link>
        </nav>
      )}
    </header>

    {userMenuOpen && (
      <div className="fixed inset-0 z-[60]">
        <button
          type="button"
          aria-label="Close account details"
          onClick={() => setUserMenuOpen(false)}
          className="absolute inset-0 bg-black/40"
        />
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="account-panel-title"
          className="absolute right-6 top-6 z-10 flex min-h-[418px] w-[min(400px,calc(100vw-32px))] flex-col overflow-hidden rounded-[20px] border border-ps-line bg-white shadow-[0_24px_70px_-20px_rgba(0,0,0,0.35)]"
        >
          <div className="flex items-center justify-between border-b border-[#ECECEC] px-5 py-4">
            <div className="flex min-w-0 items-center gap-3">
              <img src="/avatar-paul.jpg" alt="" className="size-10 rounded-full object-cover ring-1 ring-black/5" />
              <div className="min-w-0">
                <h2 id="account-panel-title" className="truncate text-[16px] font-semibold text-ps-ink">
                  {user ? `${user.first_name} ${user.last_name}` : 'Paysplit account'}
                </h2>
                <p className="text-[12px] text-ps-gray">{user?.kyc_status === 'approved' ? 'Tier 2' : 'Tier 1'}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setUserMenuOpen(false)}
              aria-label="Close account details"
              className="grid size-8 shrink-0 place-items-center rounded-full text-ps-gray hover:bg-[#F5F5F5] hover:text-ps-ink"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 space-y-5 px-5 py-5">
            <div>
              <p className="text-[12px] text-ps-gray">Account Number:</p>
              <div className="mt-1 flex items-center justify-between gap-3">
                <p className="break-all text-[21px] font-medium leading-tight tracking-[-0.03em] text-ps-ink">
                  {salaryAccountQuery.isLoading ? 'Loading…' : salaryAccount?.account_number ?? 'Not available'}
                </p>
                <button
                  type="button"
                  onClick={copyAccountNumber}
                  disabled={!salaryAccount?.account_number}
                  aria-label={accountCopied ? 'Account number copied' : 'Copy account number'}
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-[#0BA34A] hover:bg-[#EAF8EF] disabled:opacity-40"
                >
                  {accountCopied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                </button>
              </div>
            </div>
            <div>
              <p className="text-[12px] text-ps-gray">Account Name:</p>
              <p className="mt-1 text-[14px] font-medium text-ps-ink">
                {salaryAccount?.account_name ?? (user ? `${user.first_name} ${user.last_name}` : 'Not available')}
              </p>
            </div>
            <div>
              <p className="text-[12px] text-ps-gray">Bank Name:</p>
              <p className="mt-1 text-[14px] font-medium text-ps-ink">
                {salaryAccount ? `${salaryAccount.bank_name} / PaySplit` : 'Not available'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-[#ECECEC] px-5 py-4">
            <button
              type="button"
              onClick={() => logoutMutation.mutate()}
              disabled={logoutMutation.isPending}
              className="h-11 rounded-[10px] border border-ps-line text-[14px] font-medium text-ps-gray transition-colors hover:bg-[#F8F8F8] disabled:opacity-60"
            >
              {logoutMutation.isPending ? 'Signing out…' : 'Log Out'}
            </button>
            <Link
              to="/settings"
              onClick={() => setUserMenuOpen(false)}
              className="flex h-11 items-center justify-center rounded-[10px] bg-ps-blue text-[14px] font-medium text-white transition-colors hover:bg-ps-blue-strong"
            >
              View Profile
            </Link>
          </div>
        </section>
      </div>
    )}
    </>
  )
}
