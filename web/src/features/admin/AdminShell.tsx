import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, ChevronDown, LogOut, Menu, Search, X } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { PaysplitMark } from '@/components/Brand'
import { adminLogout } from './api'
import { useAdminMe } from './useAdminSession'

const navItems = [
  { to: '/admin', label: 'Overview', exact: true },
  { to: '/admin/users', label: 'Manage Users' },
  { to: '/admin/profile', label: 'Settings' },
]

export function AdminShell() {
  const { data: admin } = useAdminMe()
  const [menuOpen, setMenuOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const logoutMutation = useMutation({
    mutationFn: adminLogout,
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['admin-me'] })
      navigate('/admin/login', { replace: true })
    },
  })

  function isActive(to: string, exact?: boolean) {
    return exact ? location.pathname === to : location.pathname.startsWith(to)
  }

  const firstName = admin?.name.trim().split(/\s+/)[0] || 'Admin'

  return (
    <div className="min-h-dvh bg-[#FBFDFF]">
      <header className="sticky top-0 z-30 border-b border-[#E5E7E8] bg-white">
        <div className="mx-auto flex h-[55px] max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-7">
          <Link to="/admin" aria-label="Paysplit admin overview" className="flex shrink-0 items-center gap-2">
            <PaysplitMark className="size-[22px]" />
            <span className="text-[15px] font-medium tracking-[-0.02em] text-[#171918]">Paysplit</span>
          </Link>

          <nav className="hidden h-full flex-1 items-center justify-center md:flex" aria-label="Admin navigation">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                aria-current={isActive(item.to, item.exact) ? 'page' : undefined}
                className={`relative flex h-full items-center px-3 text-[12px] transition-colors ${
                  isActive(item.to, item.exact)
                    ? 'font-semibold text-[#343B40] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#33A7F5]'
                    : 'text-[#555B5F] hover:text-[#171918]'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <Link
              to="/admin/users"
              aria-label="Search users"
              title="Search users"
              className="grid size-[36px] place-items-center rounded-[11px] border border-[#E6E8E9] text-[#303438] hover:bg-[#F7FAFC]"
            >
              <Search className="size-[17px]" aria-hidden="true" />
            </Link>
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotificationsOpen((open) => !open)}
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                className="grid size-[36px] place-items-center rounded-[11px] border border-[#E6E8E9] text-[#303438] hover:bg-[#F7FAFC]"
              >
                <Bell className="size-[17px]" aria-hidden="true" />
              </button>
              {notificationsOpen && (
                <div role="status" className="absolute right-0 top-[44px] z-40 w-56 rounded-xl border border-[#E6E8E9] bg-white p-3 text-[12px] text-[#6F7472] shadow-lg">
                  You’re all caught up.
                </div>
              )}
            </div>
            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountOpen((open) => !open)}
                aria-label={`Admin account: ${firstName}`}
                aria-expanded={accountOpen}
                className="flex h-[36px] items-center gap-2 rounded-[11px] border border-[#E6E8E9] px-2.5 text-[12px] text-[#303438] hover:bg-[#F7FAFC]"
              >
                <Avatar name={admin?.name ?? 'Admin'} size="sm" className="!size-[20px] !text-[9px]" />
                <span className="max-w-[72px] truncate">{firstName}</span>
                <ChevronDown className="size-3.5 text-[#777E82]" aria-hidden="true" />
              </button>
              {accountOpen && (
                <div className="absolute right-0 top-[44px] z-40 w-48 rounded-xl border border-[#E6E8E9] bg-white p-1.5 shadow-lg">
                  <p className="truncate px-2.5 py-2 text-[11px] text-[#858A8D]">{admin?.email}</p>
                  <Link to="/admin/salaries" onClick={() => setAccountOpen(false)} className="block rounded-lg px-2.5 py-2 text-[12px] text-[#343B40] hover:bg-[#F6F8FA]">Salary ledger</Link>
                  <Link to="/admin/payins" onClick={() => setAccountOpen(false)} className="block rounded-lg px-2.5 py-2 text-[12px] text-[#343B40] hover:bg-[#F6F8FA]">Test pay-ins</Link>
                  <Link to="/admin/audit" onClick={() => setAccountOpen(false)} className="block rounded-lg px-2.5 py-2 text-[12px] text-[#343B40] hover:bg-[#F6F8FA]">Audit log</Link>
                  <Link to="/admin/profile" onClick={() => setAccountOpen(false)} className="block rounded-lg px-2.5 py-2 text-[12px] text-[#343B40] hover:bg-[#F6F8FA]">Settings</Link>
                  <button
                    type="button"
                    onClick={() => logoutMutation.mutate()}
                    disabled={logoutMutation.isPending}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-[#ECEEF0] px-2.5 py-2.5 text-left text-[12px] text-[#C94830] hover:bg-[#FFF7F5] disabled:opacity-60"
                  >
                    <LogOut className="size-3.5" aria-hidden="true" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={menuOpen ? 'Close admin menu' : 'Open admin menu'}
              className="grid size-9 place-items-center rounded-[10px] bg-[#F7F9FA] text-[#171918] md:hidden"
            >
              {menuOpen ? <X className="size-4" /> : <Menu className="size-4" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav className="border-t border-[#E5E7E8] bg-white px-4 py-2 md:hidden" aria-label="Mobile admin navigation">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMenuOpen(false)}
                className={`block rounded-lg px-3 py-2.5 text-[13px] ${isActive(item.to, item.exact) ? 'bg-[#F1F8FC] font-semibold text-[#218DD3]' : 'text-[#343B40] hover:bg-[#F6F8FA]'}`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        )}
      </header>

      <main className="mx-auto w-full max-w-[1440px] px-4 pb-12 pt-5 sm:px-7 sm:pt-5 lg:px-9">
        <Outlet />
      </main>
    </div>
  )
}
