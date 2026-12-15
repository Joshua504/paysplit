import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowRight, ChevronLeft, ChevronRight, Eye, LogOut, Search, ShieldCheck } from 'lucide-react'
import { DestinationDialog, DestinationField, DestinationSelect, DialogButton, formatDateTime, titleCase } from '@/features/destinations/ui'
import type { SplitRun } from '@/features/destinations/api'
import { ApiError } from '@/lib/api'
import { formatBps, formatNairaWhole, parseNairaToKobo } from '@/lib/money'
import { useAdminMe } from './useAdminSession'
import {
  createAdminPayin,
  getAdminPayin,
  getAdminRun,
  getAdminStats,
  getAdminUser,
  adminLogout,
  listAdminAudit,
  listAdminPayins,
  listAdminSalaries,
  listAdminUsers,
  updateAdminProfile,
} from './api'

function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    approved: 'bg-[#EEF5F0] text-[#0F9523]',
    successful: 'bg-[#EEF5F0] text-[#0F9523]',
    succeeded: 'bg-[#EEF5F0] text-[#0F9523]',
    completed: 'bg-[#EEF5F0] text-[#0F9523]',
    active: 'bg-[#EEF5F0] text-[#0F9523]',
    pending: 'bg-[#EAF6FF] text-[#1D7CC2]',
    partially_completed: 'bg-[#FFF6DB] text-[#8C6400]',
    action_required: 'bg-[#FFF6DB] text-[#8C6400]',
    in_progress: 'bg-[#EAF6FF] text-[#1D7CC2]',
    failed: 'bg-[#FDECEB] text-[#C94830]',
    rejected: 'bg-[#FDECEB] text-[#C94830]',
    skipped: 'bg-[#F4F4F3] text-[#555653]',
  }
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
        styles[status] ?? 'bg-[#F4F4F3] text-[#555653]'
      }`}
    >
      {titleCase(status || 'unsplit')}
    </span>
  )
}

function formatOverviewDate(date: Date) {
  const day = date.getDate()
  const suffix = day % 100 >= 11 && day % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][day % 10] ?? 'th'
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(date)
  const month = new Intl.DateTimeFormat('en-US', { month: 'long' }).format(date)
  return `${weekday}, ${month} ${day}${suffix}, ${date.getFullYear()}`
}

function RunDetailBody({ run }: { run: SplitRun }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 rounded-[14px] border border-[#E4E4E4] bg-[#FBFDFF] p-4 sm:grid-cols-4">
        <div>
          <p className="text-[11px] text-[#6F7472]">Salary</p>
          <p className="mt-0.5 tabular text-[15px] font-semibold text-[#171918]">
            {formatNairaWhole(run.salary_payment.amount)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[#6F7472]">Allocated</p>
          <p className="mt-0.5 tabular text-[15px] font-semibold text-[#171918]">
            {formatNairaWhole(run.allocated_total)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[#6F7472]">Trigger</p>
          <p className="mt-0.5 text-[14px] font-medium text-[#171918]">{titleCase(run.trigger)}</p>
        </div>
        <div>
          <p className="text-[11px] text-[#6F7472]">Status</p>
          <div className="mt-0.5">
            <StatusPill status={run.status} />
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-[14px] border border-[#E4E4E4]">
        <table className="w-full min-w-[560px] text-left text-[13px]">
          <thead className="bg-[#F7F8FA] text-[11px] uppercase tracking-wider text-[#6F7472]">
            <tr>
              <th className="px-3.5 py-2.5">Rule / Destination</th>
              <th className="px-3.5 py-2.5">Type</th>
              <th className="px-3.5 py-2.5">Requested</th>
              <th className="px-3.5 py-2.5">Actual</th>
              <th className="px-3.5 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECEEF2]">
            {run.items.map((item) => (
              <tr key={item.id}>
                <td className="px-3.5 py-2.5">
                  <p className="font-medium text-[#171918]">{item.destination_name}</p>
                  <p className="text-[11px] text-[#6F7472]">
                    Priority {item.priority} ·{' '}
                    {item.method === 'percentage' ? formatBps(item.value) : formatNairaWhole(item.value)}
                  </p>
                </td>
                <td className="px-3.5 py-2.5 text-[#555653]">{titleCase(item.destination_type)}</td>
                <td className="px-3.5 py-2.5 tabular text-[#171918]">{formatNairaWhole(item.requested_amount)}</td>
                <td className="px-3.5 py-2.5 tabular font-medium text-[#171918]">
                  {formatNairaWhole(item.actual_amount)}
                </td>
                <td className="px-3.5 py-2.5">
                  <StatusPill status={item.status} />
                  {item.reason && <p className="mt-1 text-[11px] text-[#6F7472]">{item.reason}</p>}
                  {item.transfer?.last_error && (
                    <p className="mt-1 text-[11px] text-[#C94830]">{item.transfer.last_error}</p>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function AdminDashboardPage() {
  const statsQuery = useQuery({ queryKey: ['admin-stats'], queryFn: getAdminStats })
  const { data: admin } = useAdminMe()
  const [userSearch, setUserSearch] = useState('')
  const [salarySearch, setSalarySearch] = useState('')
  const usersQuery = useQuery({
    queryKey: ['admin-overview-users', userSearch],
    queryFn: () => listAdminUsers({ q: userSearch.trim() || undefined }),
  })
  const salariesQuery = useQuery({
    queryKey: ['admin-overview-salaries', salarySearch],
    queryFn: () => listAdminSalaries({ q: salarySearch.trim() || undefined }),
  })

  const stats = statsQuery.data?.stats
  const users = usersQuery.data?.users ?? []
  const salaries = salariesQuery.data?.salaries ?? []
  const recentUsers = users.slice(0, 7)
  const recentSalaries = salaries.slice(0, 7)
  const firstName = admin?.name.trim().split(/\s+/)[0] || 'there'
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening'
  const verifiedRate = stats && stats.users > 0 ? Math.round((stats.approved_users / stats.users) * 100) : 0

  return (
    <div className="space-y-6">
      <div className="px-1 pt-1">
        <div>
          <h1 className="text-[30px] font-normal tracking-[-0.025em] text-[#171918] sm:text-[32px]">
            {greeting}, {firstName}!
          </h1>
          <p className="mt-2 text-[13px] text-[#707780]">{formatOverviewDate(new Date())}</p>
        </div>
      </div>

      {statsQuery.isLoading ? (
        <p className="text-[13px] text-[#6F7472]">Loading stats…</p>
      ) : statsQuery.isError || !stats ? (
        <p className="rounded-xl bg-[#FDECEB] p-4 text-[13px] text-[#C94830]">Could not load admin statistics.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Total Users', value: String(stats.users), hint: 'Enrolled employees', to: '/admin/users' },
            { label: 'Verified Users', value: String(stats.approved_users), hint: `${verifiedRate}% verification rate`, to: '/admin/users?kyc_status=approved' },
            { label: 'Pending Verification', value: String(stats.unverified_users), hint: 'Pending compliance ID review', to: '/admin/users' },
            { label: 'Total Salary Paid', value: formatNairaWhole(stats.salary_volume), hint: `Disbursed to ${stats.salary_recipients} employees`, to: '/admin/salaries' },
          ].map((card) => (
            <Link
              key={card.label}
              to={card.to}
              className="group min-h-[132px] rounded-[18px] border border-[#E6F2FA] bg-gradient-to-b from-[#EAF6FF] to-white px-4 py-4 transition-shadow hover:shadow-[0_8px_24px_-18px_rgba(27,103,158,0.5)] sm:px-5"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-[13px] text-[#444B51]">{card.label}</p>
                <ArrowRight className="size-4 shrink-0 text-[#707780] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </div>
              <p className="mt-7 truncate tabular text-[27px] font-semibold leading-none tracking-[-0.025em] text-[#171918] sm:text-[29px]">
                {card.value}
              </p>
              <p className="mt-2 text-[12px] text-[#747C82]">{card.hint}</p>
            </Link>
          ))}
        </div>
      )}

      <section className="rounded-[26px] border border-[#E4E7EA] bg-white p-3 sm:p-3.5">
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="min-w-0 rounded-[20px] border border-[#E8E8E8] bg-[#FAFAFA] p-2.5 sm:p-3">
            <div className="flex items-center justify-between gap-3 px-1.5 pb-2.5">
              <h2 className="text-[15px] font-medium text-[#303438]">Recent Users</h2>
              <label className="flex h-9 w-[132px] items-center gap-2 rounded-[11px] border border-[#E4E4E4] bg-[#FBFBFB] px-2.5 sm:w-[146px]">
                <Search className="size-4 shrink-0 text-[#A0A5A9]" aria-hidden="true" />
                <input
                  value={userSearch}
                  onChange={(event) => setUserSearch(event.target.value)}
                  placeholder="Search"
                  aria-label="Search recent users"
                  className="min-w-0 w-full bg-transparent text-[12px] outline-none placeholder:text-[#8A8D8C]"
                />
              </label>
            </div>
            <div className="overflow-x-auto rounded-[16px] border border-[#E6E6E6] bg-white">
              <table className="w-full min-w-[480px] text-left text-[12px]">
                <thead className="text-[10px] text-[#73797D]">
                  <tr className="h-[38px] border-b border-[#E8E8E8]">
                    <th className="w-9 px-2 font-normal"><span className="sr-only">Select</span></th>
                    <th className="px-2 font-normal">Employee</th>
                    <th className="whitespace-nowrap px-2 font-normal">Joined</th>
                    <th className="px-2 font-normal">Verification</th>
                    <th className="px-2 font-normal">Status</th>
                    <th className="w-10 px-2 text-center font-normal">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECECEC]">
                  {usersQuery.isLoading ? (
                    <tr><td colSpan={6} className="h-24 px-4 text-center text-[#73797D]">Loading users…</td></tr>
                  ) : usersQuery.isError ? (
                    <tr><td colSpan={6} className="h-24 px-4 text-center text-[#C94830]">Could not load users.</td></tr>
                  ) : recentUsers.length === 0 ? (
                    <tr><td colSpan={6} className="h-24 px-4 text-center text-[#73797D]">No matching users.</td></tr>
                  ) : recentUsers.map((user) => (
                    <tr key={user.id} className="h-[57px]">
                      <td className="px-2"><span className="mx-auto block size-[13px] rounded-[4px] border border-[#D8DDE0]" aria-hidden="true" /></td>
                      <td className="max-w-[150px] px-2">
                        <p className="truncate font-medium text-[#42474A]">{user.name}</p>
                        <p className="truncate text-[10px] text-[#A0A0A0]">{user.email}</p>
                      </td>
                      <td className="whitespace-nowrap px-2 text-[#42474A]">{new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(user.created_at))}</td>
                      <td className="px-2 text-[#42474A]">{titleCase(user.kyc_status)}</td>
                      <td className="px-2"><StatusPill status={user.status} /></td>
                      <td className="px-2 text-center">
                        <Link
                          to={`/admin/users?q=${encodeURIComponent(user.email)}`}
                          aria-label={`View ${user.name}`}
                          title={`View ${user.name}`}
                          className="inline-grid size-8 place-items-center rounded-lg text-[#767C80] hover:bg-[#F1F8FC] hover:text-[#218DD3]"
                        >
                          <Eye className="size-4" aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-3 px-1.5 pt-3 text-[11px] text-[#858A8D]">
              <span>Showing {recentUsers.length} recent {recentUsers.length === 1 ? 'user' : 'users'}</span>
              <Link to="/admin/users" className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-[#33A7F5] hover:underline">
                View Full List <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="min-w-0 rounded-[20px] border border-[#E8E8E8] bg-[#FAFAFA] p-2.5 sm:p-3">
            <div className="flex items-center justify-between gap-3 px-1.5 pb-2.5">
              <h2 className="text-[15px] font-medium text-[#303438]">Recent Salary payment</h2>
              <label className="flex h-9 w-[132px] items-center gap-2 rounded-[11px] border border-[#E4E4E4] bg-[#FBFBFB] px-2.5 sm:w-[146px]">
                <Search className="size-4 shrink-0 text-[#A0A5A9]" aria-hidden="true" />
                <input
                  value={salarySearch}
                  onChange={(event) => setSalarySearch(event.target.value)}
                  placeholder="Search"
                  aria-label="Search recent salary payments"
                  className="min-w-0 w-full bg-transparent text-[12px] outline-none placeholder:text-[#8A8D8C]"
                />
              </label>
            </div>
            <div className="overflow-x-auto rounded-[16px] border border-[#E6E6E6] bg-white">
              <table className="w-full min-w-[490px] text-left text-[12px]">
                <thead className="text-[10px] text-[#73797D]">
                  <tr className="h-[38px] border-b border-[#E8E8E8]">
                    <th className="px-2 font-normal">Employee</th>
                    <th className="px-2 font-normal">Pay ID</th>
                    <th className="px-2 font-normal">Status</th>
                    <th className="whitespace-nowrap px-2 text-right font-normal">Amount</th>
                    <th className="w-10 px-2 text-center font-normal">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECECEC]">
                  {salariesQuery.isLoading ? (
                    <tr><td colSpan={5} className="h-24 px-4 text-center text-[#73797D]">Loading salary payments…</td></tr>
                  ) : salariesQuery.isError ? (
                    <tr><td colSpan={5} className="h-24 px-4 text-center text-[#C94830]">Could not load salary payments.</td></tr>
                  ) : recentSalaries.length === 0 ? (
                    <tr><td colSpan={5} className="h-24 px-4 text-center text-[#73797D]">No matching salary payments.</td></tr>
                  ) : recentSalaries.map((salary) => (
                    <tr key={salary.id} className="h-[57px]">
                      <td className="max-w-[150px] px-2">
                        <p className="truncate font-medium text-[#42474A]">{salary.name}</p>
                        <p className="truncate text-[10px] text-[#A0A0A0]">{salary.email}</p>
                      </td>
                      <td className="max-w-[92px] truncate px-2 font-medium text-[#555B5F]" title={salary.provider_reference}>{salary.provider_reference}</td>
                      <td className="px-2"><StatusPill status={salary.run_status || 'completed'} /></td>
                      <td className="whitespace-nowrap px-2 text-right tabular font-medium text-[#168FE0]">-{formatNairaWhole(salary.amount)}</td>
                      <td className="px-2 text-center">
                        <Link
                          to={`/admin/salaries?q=${encodeURIComponent(salary.provider_reference)}`}
                          aria-label={`View salary payment ${salary.provider_reference}`}
                          title="View salary payment"
                          className="inline-grid size-8 place-items-center rounded-lg text-[#767C80] hover:bg-[#F1F8FC] hover:text-[#218DD3]"
                        >
                          <Eye className="size-4" aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-3 px-1.5 pt-3 text-[11px] text-[#858A8D]">
              <span>Showing {recentSalaries.length} recent {recentSalaries.length === 1 ? 'payment' : 'payments'}</span>
              <Link to="/admin/salaries" className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-[#33A7F5] hover:underline">
                View Full Ledger <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

export function AdminUsersPage() {
  const [searchParams] = useSearchParams()
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '')
  const [verificationFilter, setVerificationFilter] = useState<'all' | 'verified' | 'unverified'>(
    () => searchParams.get('kyc_status') === 'approved' ? 'verified' : 'all',
  )
  const [page, setPage] = useState(1)
  const statsQuery = useQuery({ queryKey: ['admin-stats'], queryFn: getAdminStats })
  const usersQuery = useQuery({
    queryKey: ['admin-users', search, verificationFilter, page],
    queryFn: () => listAdminUsers({
      q: search.trim() || undefined,
      kyc_status: verificationFilter === 'verified' ? 'approved' : verificationFilter === 'unverified' ? 'unverified' : undefined,
      limit: 10,
      offset: (page - 1) * 10,
    }),
  })

  const users = usersQuery.data?.users ?? []
  const total = usersQuery.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / 10))
  const stats = statsQuery.data?.stats
  const firstPage = Math.max(1, Math.min(page - 2, pageCount - 4))
  const visiblePages = Array.from({ length: Math.min(5, pageCount) }, (_, index) => firstPage + index)

  function chooseVerification(filter: 'all' | 'verified' | 'unverified') {
    setVerificationFilter(filter)
    setPage(1)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[26px] font-normal tracking-[-0.02em] text-[#171918]">Users</h1>
        <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#858A8D]">
          <Link to="/admin" className="text-[#33A7F5] hover:underline">Dashboard</Link>
          <span aria-hidden="true">/</span>
          <span>Manage Users</span>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Total Users', value: stats?.users ?? '—', hint: 'Enrolled Employees' },
          { label: 'Verified Users', value: stats?.approved_users ?? '—', hint: `${stats?.users ? Math.round((stats.approved_users / stats.users) * 100) : 0}% verification rate` },
          { label: 'Pending Verification', value: stats?.unverified_users ?? '—', hint: 'Pending compliance ID review' },
        ].map((card) => (
          <div key={card.label} className="min-h-[116px] rounded-[17px] bg-gradient-to-b from-[#EAF6FF] to-white px-4 py-3.5 sm:px-5">
            <div className="flex items-center justify-between text-[12px] text-[#343B40]">
              <span>{card.label}</span>
              <ChevronRight className="size-4 text-[#5C6368]" aria-hidden="true" />
            </div>
            <p className="mt-6 tabular text-[26px] font-semibold leading-none text-[#171918]">{card.value}</p>
            <p className="mt-2 text-[11px] text-[#747C82]">{card.hint}</p>
          </div>
        ))}
      </div>

      <section className="rounded-[25px] border border-[#E4E7EA] bg-white p-2.5 sm:p-3">
        <div className="rounded-[18px] border border-[#E8E8E8] bg-[#FAFAFA] p-2.5 sm:p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1 pb-2.5">
            <h2 className="text-[15px] font-medium text-[#303438]">All Employee</h2>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex h-9 w-[150px] items-center gap-2 rounded-[10px] border border-[#E4E4E4] bg-white px-2.5 sm:w-[170px]">
                <Search className="size-4 shrink-0 text-[#A0A5A9]" aria-hidden="true" />
                <input
                  value={search}
                  onChange={(event) => { setSearch(event.target.value); setPage(1) }}
                  placeholder="Search"
                  aria-label="Search employees"
                  className="min-w-0 w-full bg-transparent text-[12px] outline-none placeholder:text-[#8A8D8C]"
                />
              </label>
              <div className="flex h-9 items-center rounded-[10px] border border-[#E6E6E6] bg-[#F4F4F4] p-0.5" role="group" aria-label="Filter employee verification">
                {(['all', 'verified', 'unverified'] as const).map((filter) => (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => chooseVerification(filter)}
                    aria-pressed={verificationFilter === filter}
                    className={`h-8 rounded-[8px] px-2 text-[11px] capitalize transition-colors ${verificationFilter === filter ? 'bg-white text-[#171918] shadow-sm' : 'text-[#555B5F] hover:text-[#171918]'}`}
                  >
                    {filter === 'all' ? 'All' : filter === 'verified' ? 'Verified' : 'Unverified'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-[15px] border border-[#E5E5E5] bg-white">
            <table className="w-full min-w-[1110px] text-left text-[11px]">
              <thead className="text-[10px] text-[#73797D]">
                <tr className="h-[38px] border-b border-[#E8E8E8]">
                  <th className="px-3 font-normal">Employee</th>
                  <th className="px-2 font-normal">Country</th>
                  <th className="whitespace-nowrap px-2 font-normal">Date Joined</th>
                  <th className="px-2 font-normal">KYC Verification</th>
                  <th className="px-2 font-normal">Salary Account</th>
                  <th className="whitespace-nowrap px-2 font-normal">Total Amount paid</th>
                  <th className="px-2 font-normal">Pay date</th>
                  <th className="px-2 font-normal">Salary Amount</th>
                  <th className="w-12 px-2 text-center font-normal">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECEC]">
                {usersQuery.isLoading ? (
                  <tr><td colSpan={9} className="h-28 text-center text-[#73797D]">Loading employees…</td></tr>
                ) : usersQuery.isError ? (
                  <tr><td colSpan={9} className="h-28 text-center text-[#C94830]">Could not load employees.</td></tr>
                ) : users.length === 0 ? (
                  <tr><td colSpan={9} className="h-28 text-center text-[#73797D]">No employees match your search.</td></tr>
                ) : users.map((employee) => {
                  const payday = employee.salary_day ?? (employee.last_salary_paid_at ? new Date(employee.last_salary_paid_at).getDate() : null)
                  return (
                    <tr key={employee.id} className="h-[57px]">
                      <td className="max-w-[170px] px-3">
                        <p className="truncate font-medium text-[#303438]">{employee.name}</p>
                        <p className="truncate text-[10px] text-[#999]">{employee.email}</p>
                      </td>
                      <td className="px-2 text-[#42474A]">{formatCountryName(employee.country)}</td>
                      <td className="whitespace-nowrap px-2 text-[#42474A]">{formatAdminDateTime(employee.created_at)}</td>
                      <td className="px-2"><StatusPill status={employee.kyc_status} /></td>
                      <td className="max-w-[165px] px-2">
                        {employee.has_salary_account ? (
                          <>
                            <p className="truncate text-[#303438]">{employee.salary_account_bank || 'Active salary account'}</p>
                            <p className="text-[10px] text-[#999]">{employee.salary_account_number}</p>
                          </>
                        ) : <span className="text-[#858A8D]">Not provisioned</span>}
                      </td>
                      <td className="whitespace-nowrap px-2 tabular font-medium text-[#171918]">{formatNairaWhole(employee.salary_volume)}</td>
                      <td className="whitespace-nowrap px-2 text-[#42474A]">{payday ? formatOrdinal(payday) : '—'}</td>
                      <td className="whitespace-nowrap px-2 tabular font-medium text-[#171918]">{employee.last_salary_paid_at ? formatNairaWhole(employee.last_salary_amount) : '—'}</td>
                      <td className="px-2 text-center">
                        <Link
                          to={`/admin/users/${employee.id}`}
                          aria-label={`View ${employee.name}`}
                          title={`View ${employee.name}`}
                          className="inline-grid size-8 place-items-center rounded-lg text-[#767C80] hover:bg-[#F1F8FC] hover:text-[#218DD3]"
                        >
                          <Eye className="size-4" aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-1.5 pt-3 text-[11px] text-[#858A8D]">
            <span>Showing {total === 0 ? 0 : (page - 1) * 10 + 1}–{Math.min(page * 10, total)} of {total.toLocaleString()} activity entries</span>
            <nav className="flex items-center gap-1" aria-label="Employee pages">
              <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} className="grid size-8 place-items-center rounded-full text-[#858A8D] hover:bg-white disabled:opacity-40">
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>
              {visiblePages.map((number) => (
                <button key={number} type="button" aria-current={page === number ? 'page' : undefined} onClick={() => setPage(number)} className={`grid size-7 place-items-center rounded-full text-[10px] ${page === number ? 'bg-black font-medium text-white' : 'text-[#303438] hover:bg-white'}`}>
                  {number}
                </button>
              ))}
              {pageCount > 5 && <><span className="px-1">…</span><button type="button" onClick={() => setPage(pageCount)} className={`grid size-7 place-items-center rounded-full text-[10px] ${page === pageCount ? 'bg-black text-white' : 'text-[#303438] hover:bg-white'}`}>{pageCount}</button></>}
              <button type="button" aria-label="Next page" disabled={page >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))} className="grid size-8 place-items-center rounded-full text-[#858A8D] hover:bg-white disabled:opacity-40">
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </nav>
          </div>
        </div>
      </section>
    </div>
  )
}

function formatCountryName(country: string) {
  if (!country) return '—'
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(country) ?? country
  } catch {
    return country
  }
}

function formatAdminDateTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const datePart = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
  const timePart = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(date)
  return `${datePart} | ${timePart}`
}

function formatOrdinal(day: number) {
  const suffix = day % 100 >= 11 && day % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][day % 10] ?? 'th'
  return `${day}${suffix}`
}

type UserDetailTab = 'transactions' | 'split' | 'wallets' | 'beneficiaries' | 'profile'

export function AdminUserDetailPage() {
  const { id = '' } = useParams()
  const detailQuery = useQuery({
    queryKey: ['admin-user', id],
    queryFn: () => getAdminUser(id),
    enabled: Boolean(id),
  })
  const [activeTab, setActiveTab] = useState<UserDetailTab>('transactions')
  const [activitySearch, setActivitySearch] = useState('')
  const [activityFilter, setActivityFilter] = useState<'all' | 'wallet' | 'beneficiary'>('all')
  const [ruleFilter, setRuleFilter] = useState<'all' | 'active' | 'paused'>('all')
  const [ruleSearch, setRuleSearch] = useState('')

  if (detailQuery.isLoading) {
    return <p className="py-10 text-center text-[13px] text-[#6F7472]">Loading user details…</p>
  }
  if (detailQuery.isError || !detailQuery.data) {
    return (
      <div className="space-y-4">
        <Link to="/admin/users" className="text-[13px] text-[#218DD3] hover:underline">← Back to Manage Users</Link>
        <p className="rounded-xl bg-[#FDECEB] p-4 text-[13px] text-[#C94830]">Could not load this user’s details.</p>
      </div>
    )
  }

  const detail = detailQuery.data
  const fullName = `${detail.user.first_name} ${detail.user.last_name}`.trim()
  const salaryDay = detail.income_profile?.payday ?? detail.salary_account?.salary_day
  const cumulativeBalance = detail.wallets.reduce((sum, wallet) => sum + wallet.balance, 0)
  const tabs: { id: UserDetailTab; label: string }[] = [
    { id: 'transactions', label: 'Transactions' },
    { id: 'split', label: 'Split' },
    { id: 'wallets', label: 'Wallets' },
    { id: 'beneficiaries', label: 'Beneficiary' },
    { id: 'profile', label: 'Profile & Verification' },
  ]
  const activityRows = detail.split_runs.flatMap((run) => [
    {
      id: `salary-${run.id}`,
      reference: run.salary_payment.provider_reference,
      destination: run.salary_payment.sender_name || 'Salary account',
      category: 'Salary',
      date: run.salary_payment.paid_at,
      status: run.status,
      amount: run.salary_payment.amount,
      direction: 'in' as const,
      destinationType: 'salary',
    },
    ...run.items.map((item) => {
      const destination = item.destination_type === 'wallet'
        ? detail.wallets.find((wallet) => wallet.id === item.wallet_id)
        : detail.beneficiaries.find((beneficiary) => beneficiary.id === item.beneficiary_id)
      return {
        id: item.id,
        reference: item.transfer?.reference || run.salary_payment.provider_reference,
        destination: item.destination_name,
        category: destination?.category || titleCase(item.destination_type),
        date: run.salary_payment.paid_at,
        status: item.status,
        amount: item.actual_amount,
        direction: 'out' as const,
        destinationType: item.destination_type,
      }
    }),
  ]).sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime())
  const filteredActivity = activityRows.filter((row) => {
    const matchesType = activityFilter === 'all' || row.destinationType === activityFilter
    const query = activitySearch.trim().toLowerCase()
    return matchesType && (!query || `${row.reference} ${row.destination} ${row.category}`.toLowerCase().includes(query))
  })
  const filteredRules = detail.rules.filter((rule) => {
    const matchesStatus = ruleFilter === 'all' || rule.status === ruleFilter
    const query = ruleSearch.trim().toLowerCase()
    return matchesStatus && (!query || `${rule.name} ${rule.destination_name}`.toLowerCase().includes(query))
  })
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[26px] font-normal tracking-[-0.02em] text-[#171918]">Users</h1>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#858A8D]">
          <Link to="/admin" className="text-[#33A7F5] hover:underline">Dashboard</Link>
          <span aria-hidden="true">/</span>
          <Link to="/admin/users" className="text-[#33A7F5] hover:underline">Manage Users</Link>
          <span aria-hidden="true">/</span>
          <span>{fullName}</span>
        </div>
      </div>

      <section className="flex min-h-[150px] items-center gap-4 rounded-[22px] bg-[#FAFAFA] px-5 py-6 sm:px-7">
        <div className="grid size-[68px] shrink-0 place-items-center rounded-full border-[4px] border-white bg-[#EAF6FF] text-[19px] font-semibold text-[#218DD3] shadow-sm" aria-hidden="true">
          {fullName.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="truncate text-[24px] font-medium tracking-[-0.02em] text-[#252A2E] sm:text-[28px]">{fullName}</h2>
            <StatusPill status={detail.user.kyc_status} />
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#42474A] sm:text-[13px]">
            <span className="truncate">{detail.user.email}</span>
            <span>Country: {formatCountryName(detail.user.country)}</span>
            <span>Joined: {formatAdminDateTime(detail.user.created_at).split(' | ')[0]}</span>
          </div>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Active Wallet', value: detail.wallets.length, hint: `Cumulative balance: NGN ${formatNairaWhole(cumulativeBalance).replace('₦', '')}`, tab: 'wallets' as const },
          { label: 'Saved Beneficiaries', value: detail.beneficiaries.length, hint: `Across ${new Set(detail.beneficiaries.map((beneficiary) => beneficiary.category)).size} categories`, tab: 'beneficiaries' as const },
          { label: 'Active Split Rule', value: detail.rules.filter((rule) => rule.status === 'active').length, hint: '', tab: 'split' as const },
          { label: 'Expected Salary Date', value: salaryDay ? `${formatOrdinal(salaryDay)} of month` : 'Not set', hint: '', tab: 'profile' as const },
        ].map((card) => (
          <button key={card.label} type="button" onClick={() => setActiveTab(card.tab)} className="min-h-[138px] rounded-[18px] bg-gradient-to-b from-[#EAF6FF] to-white px-4 py-4 text-left transition-shadow hover:shadow-[0_8px_24px_-18px_rgba(27,103,158,0.5)] sm:px-5">
            <span className="flex items-center justify-between gap-2 text-[13px] text-[#343B40]">
              {card.label}<ChevronRight className="size-4 shrink-0 text-[#5C6368]" aria-hidden="true" />
            </span>
            <span className="mt-7 block truncate text-[25px] font-semibold leading-none text-[#171918]">{card.value}</span>
            {card.hint && <span className="mt-2 block text-[11px] text-[#747C82]">{card.hint}</span>}
          </button>
        ))}
      </div>

      <div className="flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-[13px] bg-[#F8F8F8] p-1" role="tablist" aria-label="User details">
        {tabs.map((tab) => (
          <button key={tab.id} type="button" role="tab" aria-selected={activeTab === tab.id} onClick={() => setActiveTab(tab.id)} className={`whitespace-nowrap rounded-[10px] px-3 py-2 text-[12px] ${activeTab === tab.id ? 'bg-[#ECECEC] font-medium text-[#171918]' : 'text-[#858585] hover:text-[#171918]'}`}>
            {tab.label}
          </button>
        ))}
      </div>

      <section className="rounded-[26px] border border-[#E4E7EA] bg-white p-2.5 sm:p-3">
        {activeTab === 'transactions' && (
          <div className="rounded-[19px] border border-[#E8E8E8] bg-[#FAFAFA] p-2.5 sm:p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3 px-1 pb-2.5">
              <h2 className="text-[16px] font-medium text-[#303438]">Financial Activity</h2>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex h-9 w-[150px] items-center gap-2 rounded-[10px] border border-[#E4E4E4] bg-white px-2.5">
                  <Search className="size-4 text-[#A0A5A9]" aria-hidden="true" />
                  <input value={activitySearch} onChange={(event) => setActivitySearch(event.target.value)} placeholder="Search" aria-label="Search user activity" className="min-w-0 w-full bg-transparent text-[12px] outline-none" />
                </label>
                <div className="flex h-9 items-center rounded-[10px] border border-[#E6E6E6] bg-[#F4F4F4] p-0.5" role="group" aria-label="Filter user activity">
                  {(['all', 'wallet', 'beneficiary'] as const).map((filter) => (
                    <button key={filter} type="button" onClick={() => setActivityFilter(filter)} aria-pressed={activityFilter === filter} className={`h-8 rounded-[8px] px-2 text-[11px] capitalize ${activityFilter === filter ? 'bg-white shadow-sm' : 'text-[#555B5F]'}`}>
                      {filter === 'all' ? 'All' : filter}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="overflow-x-auto rounded-[15px] border border-[#E5E5E5] bg-white">
              <table className="w-full min-w-[790px] text-left text-[11px]">
                <thead className="text-[10px] text-[#73797D]"><tr className="h-[38px] border-b border-[#E8E8E8]"><th className="w-9 px-2" /><th className="px-2 font-normal">Reference</th><th className="px-2 font-normal">Destination</th><th className="px-2 font-normal">Category</th><th className="whitespace-nowrap px-2 font-normal">Date</th><th className="px-2 font-normal">Status</th><th className="px-2 text-right font-normal">Amount</th><th className="w-8 px-2" /></tr></thead>
                <tbody className="divide-y divide-[#ECECEC]">
                  {filteredActivity.slice(0, 10).map((row) => (
                    <tr key={row.id} className="h-[48px]">
                      <td className="px-2"><span className="block size-[13px] rounded-[4px] border border-[#D8DDE0]" aria-hidden="true" /></td>
                      <td className="max-w-[155px] truncate px-2 text-[#42474A]" title={row.reference}>{row.reference}</td>
                      <td className="max-w-[175px] truncate px-2 text-[#42474A]">{row.destination}</td>
                      <td className="px-2"><span className="inline-flex rounded-[7px] border border-[#E7E7E7] bg-[#F8F8F8] px-2 py-1">{titleCase(row.category)}</span></td>
                      <td className="whitespace-nowrap px-2 text-[#42474A]">{formatAdminDateTime(row.date)}</td>
                      <td className="px-2"><StatusPill status={row.status} /></td>
                      <td className={`whitespace-nowrap px-2 text-right tabular font-medium ${row.direction === 'in' ? 'text-[#159B38]' : row.destinationType === 'wallet' ? 'text-[#33A7F5]' : 'text-[#D95749]'}`}>
                        {row.direction === 'in' ? '' : '−'}{formatNairaWhole(row.amount)}
                      </td>
                      <td className="px-2 text-[#8A8D8C]">›</td>
                    </tr>
                  ))}
                  {filteredActivity.length === 0 && <tr><td colSpan={8} className="h-24 text-center text-[#73797D]">No matching financial activity.</td></tr>}
                </tbody>
              </table>
            </div>
            <p className="px-1.5 pt-3 text-[11px] text-[#858A8D]">Showing {Math.min(10, filteredActivity.length)} recent {filteredActivity.length === 1 ? 'entry' : 'entries'}</p>
          </div>
        )}

        {activeTab === 'split' && (
          <div className="rounded-[19px] border border-[#E8E8E8] bg-[#FAFAFA] p-2.5 sm:p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3 px-1 pb-2.5">
              <h2 className="text-[16px] font-medium text-[#303438]">All Split Rules</h2>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex h-9 w-[150px] items-center gap-2 rounded-[10px] border border-[#E4E4E4] bg-white px-2.5"><Search className="size-4 text-[#A0A5A9]" aria-hidden="true" /><input value={ruleSearch} onChange={(event) => setRuleSearch(event.target.value)} placeholder="Search" aria-label="Search split rules" className="min-w-0 w-full bg-transparent text-[12px] outline-none" /></label>
                <div className="flex h-9 items-center rounded-[10px] border border-[#E6E6E6] bg-[#F4F4F4] p-0.5" role="group" aria-label="Filter split rules">
                  {(['all', 'active', 'paused'] as const).map((filter) => <button key={filter} type="button" onClick={() => setRuleFilter(filter)} aria-pressed={ruleFilter === filter} className={`h-8 rounded-[8px] px-2 text-[11px] capitalize ${ruleFilter === filter ? 'bg-white shadow-sm' : 'text-[#555B5F]'}`}>{filter === 'all' ? 'All' : filter}</button>)}
                </div>
              </div>
            </div>
            <div className="overflow-x-auto rounded-[15px] border border-[#E5E5E5] bg-white">
              <table className="w-full min-w-[700px] text-left text-[12px]">
                <thead className="text-[11px] text-[#73797D]"><tr className="h-[42px] border-b border-[#E8E8E8]"><th className="px-3 font-normal">Rule Name</th><th className="px-3 font-normal">Destination</th><th className="px-3 font-normal">Method</th><th className="whitespace-nowrap px-3 font-normal">Date Created</th><th className="px-3 font-normal">Status</th><th className="whitespace-nowrap px-3 text-right font-normal">Allocated This Month</th></tr></thead>
                <tbody className="divide-y divide-[#ECECEC]">
                  {filteredRules.map((rule) => {
                    const allocated = detail.monthly_rule_allocations[rule.id] ?? 0
                    return <tr key={rule.id} className="h-[54px]"><td className="px-3 font-medium text-[#303438]">{rule.name}</td><td className="px-3 text-[#42474A]">{rule.destination_name}</td><td className="px-3 tabular">{rule.method === 'percentage' ? formatBps(rule.value) : formatNairaWhole(rule.value)}</td><td className="whitespace-nowrap px-3 text-[#42474A]">{formatAdminDateTime(rule.created_at)}</td><td className="px-3"><StatusPill status={rule.status} /></td><td className="whitespace-nowrap px-3 text-right tabular font-medium">{formatNairaWhole(allocated)}</td></tr>
                  })}
                  {filteredRules.length === 0 && <tr><td colSpan={6} className="h-24 text-center text-[#73797D]">No split rules match these filters.</td></tr>}
                </tbody>
              </table>
            </div>
            <p className="px-1.5 pt-3 text-[11px] text-[#858A8D]">Showing {filteredRules.length} of {detail.rules.length} split rules</p>
          </div>
        )}

        {activeTab === 'wallets' && (
          <div className="space-y-5">
            <div className="grid gap-3 lg:grid-cols-3">
              {detail.wallets.map((wallet, index) => {
                const progress = wallet.target_amount ? Math.min(100, Math.round((wallet.balance / wallet.target_amount) * 100)) : null
                const colors = [
                  'border-[#DDF5E1] bg-[#EDFFF0] text-[#13952C]',
                  'border-[#FFE4DC] bg-[#FFF1ED] text-[#F04B2C]',
                  'border-[#EADCFD] bg-[#F7EEFF] text-[#8A38E9]',
                ]
                return (
                  <article key={wallet.id} className={`min-h-[225px] rounded-[21px] border p-5 ${colors[index % colors.length]}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid size-12 shrink-0 place-items-center rounded-[10px] bg-current/10 text-[18px] font-semibold" aria-hidden="true">{wallet.name.slice(0, 1).toUpperCase()}</span>
                        <div className="min-w-0"><h3 className="truncate text-[15px] font-medium text-[#252A2E]">{wallet.name}</h3><p className="mt-0.5 text-[12px] text-[#777]">{titleCase(wallet.category)}</p></div>
                      </div>
                      <p className="whitespace-nowrap text-[20px] font-medium text-[#252A2E]">{formatNairaWhole(wallet.balance)}</p>
                    </div>
                    <div className="mt-8 flex justify-between text-[11px] text-[#777]"><span>Target: {wallet.target_amount ? formatNairaWhole(wallet.target_amount) : 'Not set'}</span><span>{progress === null ? `${formatNairaWhole(wallet.total_allocated)} allocated` : `${progress}%`}</span></div>
                    <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/80"><div className="h-full rounded-full bg-current" style={{ width: `${progress ?? 0}%` }} /></div>
                    <p className="mt-7 border-t border-dashed border-current/20 pt-3 text-center text-[11px] text-[#777]">Created: {new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(wallet.created_at))}</p>
                  </article>
                )
              })}
              {detail.wallets.length === 0 && <p className="col-span-full rounded-xl bg-[#FAFAFA] p-8 text-center text-[13px] text-[#73797D]">No wallets saved for this user.</p>}
            </div>
            <div className="rounded-[19px] border border-[#E8E8E8] bg-[#FAFAFA] p-2.5 sm:p-3.5">
              <h2 className="px-1 pb-3 text-[16px] font-medium text-[#303438]">All Wallet Activity</h2>
              <div className="overflow-x-auto rounded-[15px] border border-[#E5E5E5] bg-white">
                <table className="w-full min-w-[700px] text-left text-[11px]"><thead className="text-[10px] text-[#73797D]"><tr className="h-[38px] border-b border-[#E8E8E8]"><th className="px-3 font-normal">Reference</th><th className="px-3 font-normal">Destination</th><th className="px-3 font-normal">Date</th><th className="px-3 font-normal">Status</th><th className="px-3 text-right font-normal">Amount</th></tr></thead><tbody className="divide-y divide-[#ECECEC]">{activityRows.filter((row) => row.destinationType === 'wallet').slice(0, 10).map((row) => <tr key={row.id} className="h-[48px]"><td className="px-3">{row.reference}</td><td className="px-3">{row.destination}</td><td className="whitespace-nowrap px-3">{formatAdminDateTime(row.date)}</td><td className="px-3"><StatusPill status={row.status} /></td><td className="px-3 text-right tabular font-medium text-[#33A7F5]">−{formatNairaWhole(row.amount)}</td></tr>)}{activityRows.filter((row) => row.destinationType === 'wallet').length === 0 && <tr><td colSpan={5} className="h-20 text-center text-[#73797D]">No wallet activity available.</td></tr>}</tbody></table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'beneficiaries' && (
          <div className="rounded-[19px] border border-[#E8E8E8] bg-[#FAFAFA] p-2.5 sm:p-3.5">
            <div className="flex items-center justify-between px-1 pb-3"><h2 className="text-[16px] font-medium text-[#303438]">All Beneficiary</h2><span className="text-[11px] text-[#858A8D]">{detail.beneficiaries.length} saved</span></div>
            <div className="overflow-x-auto rounded-[15px] border border-[#E5E5E5] bg-white">
              <table className="w-full min-w-[720px] text-left text-[12px]"><thead className="text-[11px] text-[#73797D]"><tr className="h-[42px] border-b border-[#E8E8E8]"><th className="px-3 font-normal">Recipient / Entity</th><th className="px-3 font-normal">Bank Name</th><th className="px-3 font-normal">Account Number</th><th className="px-3 font-normal">Category</th><th className="px-3 font-normal">Next split</th><th className="px-3 text-right font-normal">Status</th></tr></thead><tbody className="divide-y divide-[#ECECEC]">{detail.beneficiaries.map((beneficiary) => { const rule = detail.rules.find((candidate) => candidate.destination_type === 'beneficiary' && candidate.beneficiary_id === beneficiary.id && candidate.status === 'active'); return <tr key={beneficiary.id} className="h-[56px]"><td className="px-3 font-medium text-[#303438]">{beneficiary.name}</td><td className="px-3">{beneficiary.bank_name}</td><td className="px-3 tabular">{beneficiary.account_number}</td><td className="px-3"><span className="rounded-[7px] border border-[#E7E7E7] bg-[#F8F8F8] px-2 py-1">{titleCase(beneficiary.category)}</span></td><td className="px-3">{rule && salaryDay ? `${formatOrdinal(salaryDay)} of month` : '—'}</td><td className="px-3 text-right">{rule ? <StatusPill status="active" /> : <StatusPill status="paused" />}</td></tr>})}{detail.beneficiaries.length === 0 && <tr><td colSpan={6} className="h-24 text-center text-[#73797D]">No beneficiaries saved for this user.</td></tr>}</tbody></table>
            </div>
            <p className="px-1.5 pt-3 text-[11px] text-[#858A8D]">Showing {detail.beneficiaries.length} saved beneficiaries</p>
          </div>
        )}

        {activeTab === 'profile' && (
          <div className="grid gap-4 rounded-[19px] p-1 md:grid-cols-[420px_minmax(0,1fr)]">
            <div className="space-y-4 rounded-[20px] border border-[#E5E5E5] bg-[#FAFAFA] p-2.5 sm:p-3.5">
              <section><h2 className="px-2 py-1 text-[16px] font-medium text-[#303438]">Account Details</h2><div className="mt-2 rounded-[18px] border border-[#E5E5E5] bg-white p-4">
                <p className="text-[12px] text-[#858A8D]">Account Number</p><p className="mt-1 tabular text-[31px] font-medium tracking-[-0.03em] text-[#111]">{detail.salary_account?.account_number ?? 'Not provisioned'}</p>
                {detail.salary_account && <><p className="mt-4 text-[12px] text-[#858A8D]">Account Name</p><p className="mt-1 text-[14px] font-medium text-[#171918]">{detail.salary_account.account_name}</p><p className="mt-4 text-[12px] text-[#858A8D]">Bank Name</p><p className="mt-1 text-[14px] font-medium text-[#171918]">{detail.salary_account.bank_name}</p></>}
              </div></section>
              <section><h2 className="px-2 py-1 text-[16px] font-medium text-[#303438]">Other Details</h2><div className="mt-2 space-y-3 rounded-[18px] border border-[#E5E5E5] bg-white p-4">
                <div><p className="text-[12px] text-[#858A8D]">Salary Amount</p><p className="mt-0.5 text-[14px] font-medium text-[#171918]">{detail.income_profile ? formatNairaWhole(detail.income_profile.monthly_amount) : 'Not provided'}</p></div>
                <div><p className="text-[12px] text-[#858A8D]">Phone Number</p><p className="mt-0.5 text-[14px] font-medium text-[#171918]">{detail.user.phone || 'Not provided'}</p></div>
                <div><p className="text-[12px] text-[#858A8D]">Government ID / BVN / NIN</p><p className="mt-0.5 text-[14px] font-medium text-[#171918]">{detail.kyc?.identifier_masked || 'Not submitted'}</p></div>
                {detail.income_profile?.employer_name && <div><p className="text-[12px] text-[#858A8D]">Employer</p><p className="mt-0.5 text-[14px] font-medium text-[#171918]">{detail.income_profile.employer_name}</p></div>}
              </div></section>
            </div>
            <section className="min-h-[300px] rounded-[20px] border border-[#E5E5E5] bg-[#FAFAFA] p-2.5 sm:p-3.5">
              <h2 className="px-2 py-1 text-[16px] font-medium text-[#303438]">KYC Verification Checklist:</h2>
              <div className="mt-2 space-y-4 rounded-[18px] border border-[#E5E5E5] bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[14px] font-medium text-[#171918]">Biometric Selfie</p><p className="mt-1 text-[12px] text-[#858A8D]">Submitted: {detail.kyc?.submitted_at ? formatAdminDateTime(detail.kyc.submitted_at).split(' | ')[0] : 'Not submitted'}</p></div><div className="text-right"><StatusPill status={detail.kyc?.liveness_status === 'passed' ? 'approved' : detail.kyc?.liveness_status || 'pending'} /><p className="mt-1 text-[12px] text-[#858A8D]">by: Automated Liveness AI</p></div></div>
                <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[14px] font-medium text-[#171918]">{detail.kyc?.method ? detail.kyc.method.toUpperCase() : 'Government ID'}</p><p className="mt-1 text-[12px] text-[#858A8D]">Submitted: {detail.kyc?.submitted_at ? formatAdminDateTime(detail.kyc.submitted_at).split(' | ')[0] : 'Not submitted'}</p></div><StatusPill status={detail.kyc?.status || detail.user.kyc_status} /></div>
                {detail.kyc?.failure_reason && <p className="rounded-lg bg-[#FFF4F2] p-3 text-[12px] text-[#C94830]">{detail.kyc.failure_reason}</p>}
              </div>
            </section>
          </div>
        )}
      </section>
    </div>
  )
}

export function AdminSalariesPage() {
  const [searchParams] = useSearchParams()
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '')
  const [status, setStatus] = useState('')
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null)

  const salariesQuery = useQuery({
    queryKey: ['admin-salaries', search, status],
    queryFn: () => listAdminSalaries({ q: search.trim() || undefined, status: status || undefined }),
  })

  const runQuery = useQuery({
    queryKey: ['admin-run', selectedRunId],
    queryFn: () => getAdminRun(selectedRunId!),
    enabled: Boolean(selectedRunId),
  })

  const salaries = salariesQuery.data?.salaries ?? []

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[26px] font-normal tracking-[-0.01em] text-[#171918]">Salary transactions &amp; runs</h1>
        <p className="mt-1 text-[13px] text-[#6F7472]">Filter incoming salary payments and inspect per-rule split execution.</p>
      </div>

      <section className="rounded-[24px] border border-[#E4E4E4] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex h-10 w-full max-w-[300px] items-center gap-2 rounded-[10px] border border-[#E4E4E4] px-3">
            <Search className="size-4 text-[#6F7472]" aria-hidden="true" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer or reference"
              aria-label="Search salary transactions"
              className="min-w-0 flex-1 bg-transparent text-[13px] outline-none"
            />
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Filter by run status"
            className="h-10 rounded-[10px] border border-[#E4E4E4] bg-white px-3 text-[13px]"
          >
            <option value="">All run statuses</option>
            <option value="successful">Successful</option>
            <option value="partially_completed">Partially completed</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="unsplit">Unsplit</option>
          </select>
        </div>

        {salariesQuery.isLoading ? (
          <p className="mt-6 text-[13px] text-[#6F7472]">Loading salary transactions…</p>
        ) : salariesQuery.isError ? (
          <p className="mt-6 text-[13px] text-[#C94830]">Could not load salary transactions.</p>
        ) : salaries.length === 0 ? (
          <p className="mt-6 text-center text-[13px] text-[#6F7472]">No salary transactions match your filters.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-[13px]">
              <thead className="border-b border-[#E4E4E4] text-[11px] uppercase tracking-wider text-[#6F7472]">
                <tr>
                  <th className="py-2.5 pr-4">Customer</th>
                  <th className="py-2.5 pr-4">Amount</th>
                  <th className="py-2.5 pr-4">Allocated</th>
                  <th className="py-2.5 pr-4">Reference</th>
                  <th className="py-2.5 pr-4">Paid at</th>
                  <th className="py-2.5">Run status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF2]">
                {salaries.map((row) => (
                  <tr key={row.id}>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-[#171918]">{row.name}</p>
                      <p className="text-[11px] text-[#6F7472]">{row.email}</p>
                    </td>
                    <td className="py-3 pr-4 tabular font-medium text-[#171918]">{formatNairaWhole(row.amount)}</td>
                    <td className="py-3 pr-4 tabular text-[#555653]">{formatNairaWhole(row.allocated_total)}</td>
                    <td className="py-3 pr-4 font-mono text-[12px] text-[#555653]">{row.provider_reference}</td>
                    <td className="py-3 pr-4 text-[#6F7472]">{formatDateTime(row.paid_at)}</td>
                    <td className="py-3">
                      {row.run_id ? (
                        <button
                          type="button"
                          onClick={() => setSelectedRunId(row.run_id)}
                          className="inline-flex items-center gap-1.5 hover:opacity-80"
                        >
                          <StatusPill status={row.run_status} />
                          <span className="text-[12px] font-medium text-[#33A7F5]">View</span>
                        </button>
                      ) : (
                        <StatusPill status="unsplit" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <DestinationDialog open={Boolean(selectedRunId)} onClose={() => setSelectedRunId(null)} title="Split run breakdown">
        {runQuery.isLoading ? (
          <p className="text-[13px] text-[#6F7472]">Loading split run…</p>
        ) : runQuery.isError || !runQuery.data ? (
          <p className="text-[13px] text-[#C94830]">Could not load split run.</p>
        ) : (
          <RunDetailBody run={runQuery.data.split_run} />
        )}
      </DestinationDialog>
    </div>
  )
}

export function AdminPayinsPage() {
  const queryClient = useQueryClient()
  const usersQuery = useQuery({
    queryKey: ['admin-users-verified'],
    queryFn: () => listAdminUsers({ kyc_status: 'approved' }),
  })
  const payinsQuery = useQuery({ queryKey: ['admin-payins'], queryFn: listAdminPayins })

  const eligibleUsers = (usersQuery.data?.users ?? []).filter((u) => u.has_salary_account && u.status === 'active')
  const [userId, setUserId] = useState('')
  const [amountInput, setAmountInput] = useState('250000')
  const [narration, setNarration] = useState('Monthly salary test pay-in')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [selectedPayinId, setSelectedPayinId] = useState<string | null>(null)

  const payinDetailQuery = useQuery({
    queryKey: ['admin-payin', selectedPayinId],
    queryFn: () => getAdminPayin(selectedPayinId!),
    enabled: Boolean(selectedPayinId),
  })

  const mutation = useMutation({
    mutationFn: createAdminPayin,
    onSuccess: (data) => {
      setError(null)
      setNotice(
        `Credited ${formatNairaWhole(data.payin.amount)} to ${data.payin.user_name} (run: ${String(
          data.payin.result.run_status ?? 'done',
        )}).`,
      )
      queryClient.invalidateQueries({ queryKey: ['admin-payins'] })
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] })
      queryClient.invalidateQueries({ queryKey: ['admin-salaries'] })
    },
    onError: (err) => {
      setNotice(null)
      setError(err instanceof ApiError ? err.message : 'Could not run test pay-in.')
    },
  })

  const effectiveUserId = userId || eligibleUsers[0]?.id || ''

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setNotice(null)
    if (!effectiveUserId) {
      setError('Select an approved user with an active salary account.')
      return
    }
    let kobo: number | null
    try {
      kobo = parseNairaToKobo(amountInput)
    } catch {
      kobo = null
    }
    if (!kobo || kobo <= 0) {
      setError('Enter a valid naira amount greater than zero.')
      return
    }
    mutation.mutate({
      user_id: effectiveUserId,
      amount: kobo,
      narration: narration.trim() || undefined,
    })
  }

  const payins = payinsQuery.data?.payins ?? []

  return (
    <div className="grid gap-6 lg:grid-cols-[400px_1fr]">
      <section className="rounded-[24px] border border-[#E4E4E4] bg-white p-6">
        <h1 className="text-[20px] font-medium text-[#171918]">Trigger test salary pay-in</h1>
        <p className="mt-1 text-[13px] text-[#6F7472]">
          Credits a verified user’s salary account and immediately executes their active split rules.
        </p>

        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          <DestinationSelect
            label="Verified customer"
            value={effectiveUserId}
            onChange={(e) => setUserId(e.target.value)}
            disabled={eligibleUsers.length === 0}
          >
            {eligibleUsers.length === 0 ? (
              <option value="">No approved users with a salary account</option>
            ) : (
              eligibleUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))
            )}
          </DestinationSelect>

          <DestinationField
            label="Amount (NGN)"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder="250000"
            required
          />

          <DestinationField
            label="Narration"
            value={narration}
            onChange={(e) => setNarration(e.target.value)}
            placeholder="Monthly salary test pay-in"
          />

          {error && <p className="text-[13px] text-[#E65D48]">{error}</p>}
          {notice && <p className="rounded-xl bg-[#EEF5F0] p-3 text-[13px] text-[#0F9523]">{notice}</p>}

          <DialogButton type="submit" className="w-full" disabled={mutation.isPending || eligibleUsers.length === 0}>
            {mutation.isPending ? 'Crediting & splitting…' : 'Credit salary & run split'}
          </DialogButton>
        </form>
      </section>

      <section className="rounded-[24px] border border-[#E4E4E4] bg-white p-6">
        <h2 className="text-[18px] font-medium text-[#171918]">Pay-in history</h2>
        {payinsQuery.isLoading ? (
          <p className="mt-4 text-[13px] text-[#6F7472]">Loading pay-ins…</p>
        ) : payins.length === 0 ? (
          <p className="mt-4 text-[13px] text-[#6F7472]">No test pay-ins run yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-[13px]">
              <thead className="border-b border-[#E4E4E4] text-[11px] uppercase tracking-wider text-[#6F7472]">
                <tr>
                  <th className="py-2.5 pr-4">Customer</th>
                  <th className="py-2.5 pr-4">Amount</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4">Created</th>
                  <th className="py-2.5 text-right">Run</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF2]">
                {payins.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-[#171918]">{p.name}</p>
                      <p className="font-mono text-[11px] text-[#6F7472]">{p.provider_reference}</p>
                    </td>
                    <td className="py-3 pr-4 tabular font-medium text-[#171918]">{formatNairaWhole(p.amount)}</td>
                    <td className="py-3 pr-4">
                      <StatusPill status={p.status} />
                    </td>
                    <td className="py-3 pr-4 text-[#6F7472]">{formatDateTime(p.created_at)}</td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedPayinId(p.id)}
                        className="text-[13px] font-medium text-[#33A7F5] hover:underline"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <DestinationDialog open={Boolean(selectedPayinId)} onClose={() => setSelectedPayinId(null)} title="Pay-in & split result">
        {payinDetailQuery.isLoading ? (
          <p className="text-[13px] text-[#6F7472]">Loading result…</p>
        ) : payinDetailQuery.isError || !payinDetailQuery.data ? (
          <p className="text-[13px] text-[#C94830]">Could not load pay-in detail.</p>
        ) : payinDetailQuery.data.split_run ? (
          <RunDetailBody run={payinDetailQuery.data.split_run} />
        ) : (
          <div className="space-y-2 text-[13px]">
            <p className="font-medium text-[#171918]">
              Pay-in credited ({formatNairaWhole(payinDetailQuery.data.payin.amount)}), no split run created.
            </p>
            <p className="text-[#6F7472]">
              Reason: {String(payinDetailQuery.data.payin.result?.run_status ?? 'no active rules')}
            </p>
          </div>
        )}
      </DestinationDialog>
    </div>
  )
}

export function AdminAuditPage() {
  const [actorType, setActorType] = useState('')
  const [query, setQuery] = useState('')

  const auditQuery = useQuery({
    queryKey: ['admin-audit', actorType, query],
    queryFn: () => listAdminAudit({ actor_type: actorType || undefined, q: query.trim() || undefined }),
  })

  const logs = auditQuery.data?.audit ?? []

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[26px] font-normal tracking-[-0.01em] text-[#171918]">Audit log</h1>
        <p className="mt-1 text-[13px] text-[#6F7472]">Immutable record of administrative, security and money-moving actions.</p>
      </div>

      <section className="rounded-[24px] border border-[#E4E4E4] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex h-10 w-full max-w-[300px] items-center gap-2 rounded-[10px] border border-[#E4E4E4] px-3">
            <Search className="size-4 text-[#6F7472]" aria-hidden="true" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by action or target"
              aria-label="Filter audit logs"
              className="min-w-0 flex-1 bg-transparent text-[13px] outline-none"
            />
          </label>
          <select
            value={actorType}
            onChange={(e) => setActorType(e.target.value)}
            aria-label="Filter by actor type"
            className="h-10 rounded-[10px] border border-[#E4E4E4] bg-white px-3 text-[13px]"
          >
            <option value="">All actors</option>
            <option value="admin">Admin</option>
            <option value="user">Customer</option>
            <option value="system">System</option>
          </select>
        </div>

        {auditQuery.isLoading ? (
          <p className="mt-6 text-[13px] text-[#6F7472]">Loading audit log…</p>
        ) : auditQuery.isError ? (
          <p className="mt-6 text-[13px] text-[#C94830]">Could not load audit log.</p>
        ) : logs.length === 0 ? (
          <div className="mt-6 flex flex-col items-center py-10 text-center">
            <ShieldCheck className="size-8 text-[#BEC2CC]" />
            <p className="mt-2 text-[14px] font-medium text-[#171918]">No audit entries yet</p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13px]">
              <thead className="border-b border-[#E4E4E4] text-[11px] uppercase tracking-wider text-[#6F7472]">
                <tr>
                  <th className="py-2.5 pr-4">Time</th>
                  <th className="py-2.5 pr-4">Actor</th>
                  <th className="py-2.5 pr-4">Action</th>
                  <th className="py-2.5 pr-4">Target</th>
                  <th className="py-2.5">IP / Request</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF2]">
                {logs.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-3 pr-4 text-[#6F7472]">{formatDateTime(entry.created_at)}</td>
                    <td className="py-3 pr-4">
                      <StatusPill status={entry.actor_type} />
                    </td>
                    <td className="py-3 pr-4 font-mono text-[12px] font-medium text-[#171918]">{entry.action}</td>
                    <td className="py-3 pr-4 text-[12px] text-[#555653]">
                      {entry.target_type ? `${entry.target_type} · ${entry.target_id.slice(0, 8)}` : '—'}
                    </td>
                    <td className="py-3 font-mono text-[11px] text-[#6F7472]">
                      {entry.ip || '—'} {entry.request_id ? `· ${entry.request_id}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export function AdminProfilePage() {
  const { data: admin } = useAdminMe()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [firstNameDraft, setFirstNameDraft] = useState<string | null>(null)
  const [lastNameDraft, setLastNameDraft] = useState<string | null>(null)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [profileNotice, setProfileNotice] = useState<string | null>(null)
  const [logoutError, setLogoutError] = useState<string | null>(null)

  const currentName = (admin?.name ?? '').trim().split(/\s+/).filter(Boolean)
  const firstName = firstNameDraft ?? currentName[0] ?? ''
  const lastName = lastNameDraft ?? currentName.slice(1).join(' ')
  const updatedName = [firstName, lastName].filter(Boolean).join(' ').trim()
  const hasNameChanges = updatedName !== (admin?.name ?? '').trim()

  const profileMutation = useMutation({
    mutationFn: updateAdminProfile,
    onSuccess: (data) => {
      setProfileError(null)
      setProfileNotice('Personal details saved.')
      const savedName = data.admin.name.trim().split(/\s+/).filter(Boolean)
      setFirstNameDraft(savedName[0] ?? '')
      setLastNameDraft(savedName.slice(1).join(' '))
      queryClient.setQueryData(['admin-me'], data.admin)
    },
    onError: (err) => {
      setProfileNotice(null)
      setProfileError(err instanceof ApiError ? err.message : 'Could not update personal details.')
    },
  })

  const passwordMutation = useMutation({
    mutationFn: updateAdminProfile,
    onSuccess: (data) => {
      setPasswordError(null)
      setPasswordNotice('Password changed successfully.')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      queryClient.setQueryData(['admin-me'], data.admin)
    },
    onError: (err) => {
      setPasswordNotice(null)
      setPasswordError(err instanceof ApiError ? err.message : 'Could not change your password.')
    },
  })

  const logoutMutation = useMutation({
    mutationFn: adminLogout,
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['admin-me'] })
      navigate('/admin/login', { replace: true })
    },
    onError: () => setLogoutError('Could not sign out. Please try again.'),
  })

  function onProfileSubmit(event: FormEvent) {
    event.preventDefault()
    if (updatedName) profileMutation.mutate({ name: updatedName })
  }

  function onPasswordSubmit(event: FormEvent) {
    event.preventDefault()
    setPasswordError(null)
    setPasswordNotice(null)
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.')
      return
    }
    passwordMutation.mutate({ current_password: currentPassword, new_password: newPassword })
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[24px] font-normal tracking-[-0.02em] text-[#171918]">Setting</h1>
        <div className="mt-1.5 flex items-center gap-2 text-[12px] text-[#858A8D]">
          <Link to="/admin" className="text-[#33A7F5] hover:underline">Dashboard</Link>
          <span aria-hidden="true">/</span>
          <span>Setting</span>
        </div>
      </div>

      <section className="grid gap-3 rounded-[26px] border border-[#E4E7EA] bg-white p-3 sm:p-3.5 lg:grid-cols-[minmax(280px,350px)_minmax(0,1fr)]">
        <aside className="rounded-[18px] bg-gradient-to-b from-[#EAF6FF] to-white p-4 sm:p-5">
          <div className="flex items-center gap-4 border-b border-[#DAEFFC] pb-5">
            <span className="grid size-16 shrink-0 place-items-center rounded-full bg-white ring-[3px] ring-white shadow-sm">
              <span className="grid size-[54px] place-items-center rounded-full bg-[#D9F0FF] text-[19px] font-semibold text-[#218DD3]">
                {(admin?.name ?? 'Admin').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || 'A'}
              </span>
            </span>
            <div className="min-w-0">
              <p className="truncate text-[20px] font-medium tracking-[-0.03em] text-[#171918]">{admin?.name || 'Administrator'}</p>
              <p className="mt-1 text-[12px] text-[#858A8D]">Administrator</p>
            </div>
          </div>

          <dl className="space-y-3 py-5 text-[12px]">
            <div className="flex items-start justify-between gap-3">
              <dt className="shrink-0 text-[#9A9FA2]">Account ID:</dt>
              <dd className="break-all text-right font-medium text-[#303438]">{admin?.email || '—'}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[#9A9FA2]">Created:</dt>
              <dd className="font-medium text-[#303438]">
                {admin?.created_at ? new Date(admin.created_at).toLocaleDateString('en-CA') : '—'}
              </dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={() => { setLogoutError(null); logoutMutation.mutate() }}
            disabled={logoutMutation.isPending}
            className="flex h-[54px] w-full items-center justify-center gap-2 rounded-[12px] border border-[#55B8FF] bg-white text-[14px] font-medium text-[#33A7F5] transition-colors hover:bg-[#F4FAFF] disabled:cursor-wait disabled:opacity-60"
          >
            <LogOut className="size-4" aria-hidden="true" />
            {logoutMutation.isPending ? 'Signing out…' : 'Sign Out'}
          </button>
          {logoutError && <p role="alert" className="mt-2 text-center text-[12px] text-[#C94830]">{logoutError}</p>}
        </aside>

        <div className="rounded-[22px] border border-[#E8E8E8] bg-[#FAFAFA] p-2.5 sm:p-3.5">
          <section aria-labelledby="admin-personal-details" className="space-y-3">
            <h2 id="admin-personal-details" className="px-1 text-[15px] font-medium text-[#303438]">Personal details</h2>
            <form onSubmit={onProfileSubmit} className="rounded-[17px] border border-[#E5E5E5] bg-white p-3 sm:p-3.5">
              <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-[12px] font-medium text-[#59636A]">First name</span>
                  <input
                    aria-label="First name"
                    autoComplete="given-name"
                    value={firstName}
                    onChange={(event) => setFirstNameDraft(event.target.value)}
                    required
                    className="h-[54px] w-full rounded-[11px] border border-[#DDE1E6] bg-white px-3 text-[14px] text-[#303438] outline-none transition focus:border-[#55B8FF] focus:ring-2 focus:ring-[#55B8FF]/15"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-[12px] font-medium text-[#59636A]">Last name</span>
                  <input
                    aria-label="Last name"
                    autoComplete="family-name"
                    value={lastName}
                    onChange={(event) => setLastNameDraft(event.target.value)}
                    required
                    className="h-[54px] w-full rounded-[11px] border border-[#DDE1E6] bg-white px-3 text-[14px] text-[#303438] outline-none transition focus:border-[#55B8FF] focus:ring-2 focus:ring-[#55B8FF]/15"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-[12px] font-medium text-[#59636A]">Email address</span>
                  <input
                    aria-label="Email address"
                    type="email"
                    autoComplete="email"
                    value={admin?.email ?? ''}
                    readOnly
                    className="h-[54px] w-full rounded-[11px] border border-[#DDE1E6] bg-white px-3 text-[14px] text-[#7B8790] outline-none"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-[12px] font-medium text-[#59636A]">Phone number</span>
                  <input
                    aria-label="Phone number"
                    value="Not available"
                    readOnly
                    className="h-[54px] w-full rounded-[11px] border border-[#DDE1E6] bg-white px-3 text-[14px] text-[#7B8790] outline-none"
                  />
                </label>
              </div>
              {profileError && <p role="alert" className="mt-3 text-[12px] text-[#C94830]">{profileError}</p>}
              {profileNotice && <p role="status" className="mt-3 text-[12px] text-[#0F9523]">{profileNotice}</p>}
              <div className="mt-3 flex justify-end">
                <DialogButton type="submit" disabled={profileMutation.isPending || !updatedName || !hasNameChanges}>
                  {profileMutation.isPending ? 'Saving…' : 'Save personal details'}
                </DialogButton>
              </div>
            </form>
          </section>

          <section aria-labelledby="admin-security" className="mt-4 space-y-3">
            <h2 id="admin-security" className="px-1 text-[15px] font-medium text-[#303438]">Security</h2>
            <form onSubmit={onPasswordSubmit} className="rounded-[17px] border border-[#E5E5E5] bg-white p-3 sm:p-3.5">
              <div className="mb-3">
                <h3 className="text-[13px] font-medium text-[#303438]">Password</h3>
                <p className="mt-1 text-[12px] text-[#9A9FA2]">Choose a strong password to protect your administrator account.</p>
              </div>
              <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="mb-1.5 block text-[12px] font-medium text-[#59636A]">Current Password</span>
                  <input
                    aria-label="Current password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Enter current password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    required
                    className="h-[54px] w-full rounded-[11px] border border-[#DDE1E6] bg-white px-3 text-[14px] text-[#303438] outline-none transition placeholder:text-[#8A94A8] focus:border-[#55B8FF] focus:ring-2 focus:ring-[#55B8FF]/15"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-[12px] font-medium text-[#59636A]">New Password</span>
                  <input
                    aria-label="New password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Enter new password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    required
                    className="h-[54px] w-full rounded-[11px] border border-[#DDE1E6] bg-white px-3 text-[14px] text-[#303438] outline-none transition placeholder:text-[#8A94A8] focus:border-[#55B8FF] focus:ring-2 focus:ring-[#55B8FF]/15"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-[12px] font-medium text-[#59636A]">Confirm New Password</span>
                  <input
                    aria-label="Confirm new password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Re-enter new password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    required
                    className="h-[54px] w-full rounded-[11px] border border-[#DDE1E6] bg-white px-3 text-[14px] text-[#303438] outline-none transition placeholder:text-[#8A94A8] focus:border-[#55B8FF] focus:ring-2 focus:ring-[#55B8FF]/15"
                  />
                </label>
              </div>
              {passwordError && <p role="alert" className="mt-3 text-[12px] text-[#C94830]">{passwordError}</p>}
              {passwordNotice && <p role="status" className="mt-3 text-[12px] text-[#0F9523]">{passwordNotice}</p>}
              <div className="mt-3 flex justify-start">
                <DialogButton type="submit" disabled={passwordMutation.isPending}>
                  {passwordMutation.isPending ? 'Changing…' : 'Change password'}
                </DialogButton>
              </div>
            </form>
          </section>
        </div>
      </section>
    </div>
  )
}
