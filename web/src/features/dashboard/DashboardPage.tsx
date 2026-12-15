import { createElement, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  Bell,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import { cn } from '@/lib/cn'
import { formatNairaWhole } from '@/lib/money'
import { useMe } from '@/features/auth/useSession'
import {
  getIncomeProfile,
  getSalaryAccount,
  listBeneficiaries,
  listRules,
  listWallets,
  type Wallet,
} from '@/features/destinations/api'
import { accentStyles, categoryIcon, categoryLabels } from '@/features/destinations/ui'
import { getDashboard } from '@/features/records/api'
import { CashFlowChart } from './CashFlowChart'
import { TopNav } from './TopNav'

type Activity = {
  destination: string
  category: string
  date: string
  status: string
  amount: string
}

const notifications = [
  'Split ₦47,500 to Emergency wallet account Lorem Ipsum is simply dummy.',
  'Salary of ₦850,000 was received in your salary account.',
  'Rent 2027 rule is ready for the next salary run.',
]



export function DashboardPage({
  navMode = 'app',
  hideSetupChecklist = false,
}: { navMode?: 'app' | 'kyc'; hideSetupChecklist?: boolean } = {}) {
  const { data: user } = useMe()
  const now = new Date()
  const hour = now.getHours()
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening'
  const day = now.getDate()
  const ordinal = day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th'
  const weekday = now.toLocaleDateString('en-NG', { weekday: 'long' })
  const month = now.toLocaleDateString('en-NG', { month: 'long' })
  const dateLabel = `${weekday}, ${month} ${day}${ordinal}, ${now.getFullYear()}`
  const accountName = user ? `${user.first_name} ${user.last_name}` : 'Paul Clarke'
  const [balanceVisible, setBalanceVisible] = useState(true)
  const [notificationIndex, setNotificationIndex] = useState(0)
  const [activeTab, setActiveTab] = useState<'All Transactions' | 'Wallets' | 'Beneficiaries'>(
    'All Transactions',
  )
  const [search, setSearch] = useState('')

  const dashboardQuery = useQuery({ queryKey: ['dashboard'], queryFn: getDashboard })
  const salaryQuery = useQuery({ queryKey: ['salary-account'], queryFn: getSalaryAccount })
  const walletsQuery = useQuery({ queryKey: ['wallets'], queryFn: async () => (await listWallets()).wallets })
  const incomeQuery = useQuery({ queryKey: ['income-profile'], queryFn: getIncomeProfile })
  const beneficiariesQuery = useQuery({ queryKey: ['beneficiaries'], queryFn: async () => (await listBeneficiaries()).beneficiaries })
  const rulesQuery = useQuery({ queryKey: ['rules'], queryFn: async () => (await listRules()).rules })

  const dashboard = dashboardQuery.data?.dashboard
  const salaryAccount = salaryQuery.data?.salary_account
  const realWallets = walletsQuery.data ?? []
  const salaryBalance = dashboard?.salary_balance ?? 0
  const totalReceived = dashboard?.total_received ?? 0
  const totalAllocated = dashboard?.total_allocated ?? 0
  const walletTotal = dashboard?.wallet_total ?? 0
  const nextDate = dashboard?.next_salary_date ?? '—'
  const allocationPct = totalReceived > 0 ? Math.round((totalAllocated / totalReceived) * 100) : 0
  const kycDone = user?.kyc_status === 'approved'
  const setupDone =
    Boolean(incomeQuery.data?.income_profile) &&
    (realWallets.length > 0) &&
    (beneficiariesQuery.data?.length ?? 0) > 0 &&
    (rulesQuery.data?.length ?? 0) > 0
  const showSetupChecklist = !hideSetupChecklist && !(kycDone && setupDone)

  const rows = useMemo(() => {
    const source: Activity[] = (dashboard?.recent_transactions ?? []).map((tx) => {
      const sign = tx.direction === 'in' ? '+' : tx.direction === 'out' ? '-' : ''
      return {
        destination: tx.destination_name || tx.sender_name || tx.account_name || tx.label,
        category: tx.type === 'salary_received' ? 'Salary' : tx.transfer_status ? 'Payout' : 'Allocation',
        date: new Date(tx.created_at).toLocaleDateString('en-NG', { month: 'short', day: 'numeric', year: 'numeric' }),
        status: tx.transfer_status
          ? tx.transfer_status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
          : 'Success',
        amount: `${sign}${formatNairaWhole(tx.amount)}`,
      }
    })
    if (activeTab === 'Beneficiaries') return []
    const base = activeTab === 'Wallets' ? source.filter((row) => row.category !== 'Payout') : source
    const term = search.trim().toLowerCase()
    if (!term) return base
    return base.filter(
      (row) =>
        row.destination.toLowerCase().includes(term) ||
        row.category.toLowerCase().includes(term) ||
        row.date.toLowerCase().includes(term),
    )
  }, [activeTab, search, dashboard])

  const exportActivity = () => {
    const source = (dashboard?.recent_transactions ?? []).map((tx) => [
      tx.label,
      tx.reference,
      new Date(tx.created_at).toLocaleString('en-NG'),
      tx.direction,
      formatNairaWhole(tx.amount),
    ])
    const csv = [['Description', 'Reference', 'Date', 'Direction', 'Amount'], ...source]
      .map((row) => row.map((cell) => `"${cell}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'paysplit-activity.csv'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="min-h-dvh bg-ps-bg font-sans text-ps-ink">
      <TopNav mode={navMode} />

      <section className="relative h-[300px] overflow-hidden bg-[#0A1018] lg:h-[322px]">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(60% 120% at 54% 35%, rgba(51,167,245,0.13) 0%, rgba(10,16,24,0) 60%), linear-gradient(105deg, #061722 0%, #0A1117 56%, #141414 100%)',
          }}
        />

        <div className="absolute left-1/2 top-[92px] z-10 hidden w-[310px] -translate-x-1/2 lg:block">
          <div className="absolute left-[14px] top-[14px] h-[190px] w-[310px] rounded-[14px] border border-white/5 bg-[#0D1A26]" />
          <div className="relative h-[243px] rounded-[14px] border border-[#1B2B39] bg-gradient-to-br from-[#0B141E] to-[#0E1B27] p-5 shadow-[0_28px_50px_-24px_rgba(0,0,0,0.8)]">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-[13px] text-white">
                <Bell className="size-3.5" aria-hidden="true" />
                Notification
              </span>
              <Link
                to="/transactions"
                className="flex items-center gap-1 text-[12px] font-medium text-ps-blue hover:text-white"
              >
                View
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
            <p className="mt-10 max-w-[255px] text-[16px] leading-[1.5] text-white/90">
              {notifications[notificationIndex]}
            </p>
            <div className="absolute inset-x-0 bottom-[17px] flex justify-center gap-1.5">
              {notifications.map((notification, index) => (
                <button
                  key={notification}
                  type="button"
                  onClick={() => setNotificationIndex(index)}
                  aria-label={`Show notification ${index + 1}`}
                  aria-current={index === notificationIndex}
                  className={cn(
                    'h-[3px] rounded-full transition-all',
                    index === notificationIndex ? 'w-4 bg-ps-blue' : 'w-4 bg-white/20',
                  )}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="pointer-events-none relative mx-auto flex h-full max-w-[1440px] flex-col justify-end px-5 pb-8 lg:px-9 lg:pb-4">
          <h1 className="text-[30px] font-bold leading-[1.1] tracking-[-0.02em] text-white sm:text-[38px]">
            {greeting}, {user?.first_name ?? 'Paul'}!
          </h1>
          <p className="mt-3 text-[14px] text-white/70 sm:text-[15px]">{dateLabel}</p>

          <div className="pointer-events-auto mt-5 flex gap-2 sm:gap-3 lg:hidden">
            <button
              type="button"
              onClick={exportActivity}
              className="flex h-10 items-center gap-2 rounded-[10px] border border-white/15 bg-white/5 px-4 text-[13px] font-medium text-white"
            >
              Export
              <Download className="size-3.5" aria-hidden="true" />
            </button>
            <Link
              to="/wallets"
              className="flex h-10 items-center gap-1.5 rounded-[10px] bg-ps-blue px-4 text-[13px] font-semibold text-white"
            >
              <Plus className="size-4" aria-hidden="true" />
              Create Wallet
            </Link>
          </div>
        </div>

        <div className="absolute bottom-5 right-9 hidden items-center gap-3 lg:flex">
          <button
            type="button"
            onClick={exportActivity}
            className="flex h-[60px] items-center gap-2 rounded-[12px] border border-white/20 bg-white/5 px-5 text-[14px] font-medium text-white transition-colors hover:bg-white/10"
          >
            Export
            <Download className="size-4" aria-hidden="true" />
          </button>
          <Link
            to="/wallets"
            className="flex h-[60px] items-center gap-2 rounded-[12px] bg-ps-blue px-5 text-[14px] font-semibold text-white transition-colors hover:bg-ps-blue-strong"
          >
            <Plus className="size-4" aria-hidden="true" />
            Create Wallet
          </Link>
        </div>
      </section>

      {showSetupChecklist && <SetupChecklistBanner kycDone={kycDone} setupDone={setupDone} />}

      <section className={`mx-auto grid max-w-[1440px] grid-cols-1 gap-4 px-5 ${showSetupChecklist ? 'pt-0' : 'pt-[52px]'} sm:grid-cols-2 lg:min-h-[168px] lg:grid-cols-[440px_repeat(3,minmax(0,1fr))] lg:gap-5`}>
        <div className="flex flex-col justify-center px-4 py-2 sm:col-span-2 lg:col-span-1 lg:justify-start lg:pt-[50px]">
          <p className="text-[15px] text-ps-ink sm:text-[16px]">Salary Account Balance</p>
          <div className="mt-2 flex items-center gap-3">
            <p className="text-[34px] font-extrabold leading-none tracking-[-0.02em] sm:text-[42px]">
              {balanceVisible ? formatNairaWhole(salaryBalance) : '₦••••••'}
            </p>
            <button
              type="button"
              onClick={() => setBalanceVisible((visible) => !visible)}
              aria-label={balanceVisible ? 'Hide balance' : 'Show balance'}
              className="text-ps-ink/70 transition-colors hover:text-ps-ink"
            >
              {balanceVisible ? (
                <Eye className="size-5" aria-hidden="true" />
              ) : (
                <EyeOff className="size-5" aria-hidden="true" />
              )}
            </button>
          </div>
          <p className="mt-2 text-[13px] lg:mt-6">
            <span className="text-ps-gray">
              {salaryAccount ? `*****${salaryAccount.account_number.slice(-4)} ${accountName}` : accountName}
            </span>{' '}
            <Link to="/settings" className="ml-2 font-medium text-ps-blue hover:underline">
              View Account Details
            </Link>
          </p>
        </div>

        <StatCard
          to="/splits"
          title="Split Allocation"
          value={formatNairaWhole(totalAllocated)}
          left={`${dashboard?.recent_runs?.length ?? 0} Split running`}
          right={
            <span className="flex items-center gap-1 font-medium text-ps-green">
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
              {allocationPct}% of Salary
            </span>
          }
        />
        <StatCard
          to="/wallets"
          title="Total in Wallets"
          value={formatNairaWhole(walletTotal)}
          left="Active wallets"
          right={`${realWallets.length} Target wallets`}
        />
        <StatCard
          to="/splits"
          title="Expected Next Split Run"
          value={nextDate}
          left="Fund Status:"
          right={
            <span
              className={`rounded-[4px] px-2 py-0.5 text-[11px] font-medium ${
                salaryBalance > 0 ? 'bg-[#EAFFED] text-[#0F7A22]' : 'bg-[#FFEDE8] text-ps-red'
              }`}
            >
              {salaryBalance > 0 ? 'Available' : 'Unavailable'}
            </span>
          }
        />
      </section>

      <main className="mx-auto mt-8 w-full max-w-[1440px] px-5 lg:mt-[10px]">
        <div className="rounded-[28px] border border-ps-line bg-white p-4 lg:rounded-[32px]">
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_396px]">
            <div className="flex min-w-0 flex-col gap-4">
              <section className="flex flex-1 flex-col px-1 pt-[18px] sm:px-5">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                  <div>
                    <h2 className="text-[16px] font-semibold text-ps-ink sm:text-[18px]">
                      Salary Allocation &amp; Split Cash Flow
                    </h2>
                    <div className="mt-3 flex flex-wrap items-baseline gap-2.5">
                      <p className="text-[28px] font-extrabold leading-none tracking-[-0.02em] sm:text-[32px]">
                        {formatNairaWhole(totalReceived)}
                      </p>
                      <span className="text-[13px] font-medium text-ps-green">{allocationPct}% allocated</span>
                      <span className="text-[13px] text-ps-gray">of salary received</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 sm:gap-12">
                    <div className="flex items-center gap-3 text-[13px] text-ps-ink">
                      <span className="flex items-center gap-1.5">
                        <span className="size-2 rounded-full bg-ps-blue" />
                        Wallets
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="size-2 rounded-full bg-ps-ink" />
                        Beneficiaries
                      </span>
                    </div>
                    <button
                      type="button"
                      className="flex h-10 min-w-[156px] items-center justify-between gap-2 rounded-[10px] border border-ps-line bg-white px-3.5 text-[13px] text-ps-ink"
                      aria-label="Date range: December 01 to December 09"
                    >
                      Dec 01 - Dec 09
                      <ChevronDown className="size-4 text-ps-gray" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <CashFlowChart data={dashboard?.cash_flow ?? []} />
              </section>

              <ActivityCard
                rows={rows}
                activeTab={activeTab}
                onTabChange={setActiveTab}
                search={search}
                onSearchChange={setSearch}
              />
            </div>

            <div className="flex flex-col gap-4">
              <PartitionCard dashboard={dashboard} />
              <WalletsCard wallets={realWallets} />
            </div>
          </div>
        </div>
      </main>

      <div className="h-10" />
    </div>
  )
}

function StatCard({
  title,
  value,
  left,
  right,
  to,
}: {
  title: string
  value: string
  left: string
  right: ReactNode
  to: string
}) {
  return (
    <Link
      to={to}
      className="group flex h-[147px] flex-col justify-between rounded-[12px] bg-gradient-to-b from-ps-mint to-white px-5 py-4 transition-shadow hover:shadow-[0_18px_34px_-28px_rgba(51,167,245,0.55)]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[15px] text-ps-ink sm:text-[16px]">{title}</span>
        <ChevronRight
          className="size-4 text-ps-gray transition-transform group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </div>
      <p className="text-[26px] font-extrabold leading-none tracking-[-0.02em] sm:text-[30px]">{value}</p>
      <div className="flex items-end justify-between gap-2 text-[12px] text-ps-gray sm:text-[13px]">
        <span>{left}</span>
        <span className="text-right">{right}</span>
      </div>
    </Link>
  )
}

function ActivityCard({
  rows,
  activeTab,
  onTabChange,
  search,
  onSearchChange,
}: {
  rows: Activity[]
  activeTab: 'All Transactions' | 'Wallets' | 'Beneficiaries'
  onTabChange: (tab: 'All Transactions' | 'Wallets' | 'Beneficiaries') => void
  search: string
  onSearchChange: (value: string) => void
}) {
  const tabs = ['All Transactions', 'Wallets', 'Beneficiaries'] as const

  return (
    <section className="flex h-[240px] flex-col overflow-hidden rounded-[20px] border border-ps-line bg-[#F9F9F9]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-3 pt-4 sm:px-5">
        <h2 className="text-[16px] font-semibold text-ps-ink sm:text-[18px]">Recent Activity &amp; Splits</h2>
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex h-9 w-[150px] items-center gap-2 rounded-[8px] border border-ps-line bg-white px-3">
            <Search className="size-3.5 shrink-0 text-ps-gray" aria-hidden="true" />
            <input
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search"
              aria-label="Search activity"
              className="min-w-0 flex-1 bg-transparent text-[12px] text-ps-ink outline-none placeholder:text-ps-gray"
            />
          </label>
          <div className="flex h-9 items-center rounded-[8px] bg-[#F1F1F1] p-0.5">
            {tabs.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => onTabChange(tab)}
                className={cn(
                  'h-8 rounded-[6px] px-3 text-[11px] transition-colors sm:px-3.5 sm:text-[12px]',
                  activeTab === tab ? 'bg-white text-ps-ink shadow-sm' : 'text-ps-gray hover:text-ps-ink',
                )}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-x-auto">
        <div className="min-w-[760px]">
          <div className="grid grid-cols-[32px_minmax(0,1.35fr)_150px_140px_100px_130px_20px] items-center gap-3 border-y border-ps-line px-4 py-3 text-[11px] text-ps-gray sm:px-5">
            <span aria-hidden="true" />
            <span>Destination / Rule</span>
            <span>Category</span>
            <span>Date</span>
            <span>Status</span>
            <span>Amount</span>
            <span aria-hidden="true" />
          </div>

          {rows.map((row) => (
            <Link
              key={`${row.destination}-${row.date}`}
              to="/transactions"
              className="grid grid-cols-[32px_minmax(0,1.35fr)_150px_140px_100px_130px_20px] items-center gap-3 border-b border-ps-line bg-white px-4 py-3 text-[12px] transition-colors last:border-b-0 hover:bg-[#FBFDFF] sm:px-5 sm:text-[13px]"
            >
              <input
                type="checkbox"
                aria-label={`Select ${row.destination} on ${row.date}`}
                className="size-3.5 rounded-[3px] border-ps-line accent-ps-blue"
                onClick={(event) => event.stopPropagation()}
              />
              <span className="flex min-w-0 items-center gap-2">
                <RefreshCw className="size-3.5 shrink-0 text-ps-blue" aria-hidden="true" />
                <span className="truncate text-ps-ink">{row.destination}</span>
              </span>
              <span>
                <span className="rounded-[6px] bg-[#F4F4F3] px-2 py-0.5 text-[11px] text-ps-ink">
                  {row.category}
                </span>
              </span>
              <span className="whitespace-nowrap text-ps-ink">{row.date}</span>
              <span>
                <span className="rounded-full bg-[#EAFFED] px-2 py-0.5 text-[10px] font-medium text-[#589E67]">
                  {row.status}
                </span>
              </span>
              <span className="font-medium text-ps-blue">{row.amount}</span>
              <ChevronRight className="size-4 text-ps-gray" aria-hidden="true" />
            </Link>
          ))}

          {rows.length === 0 && (
            <div className="border-b border-ps-line bg-white px-5 py-8 text-center text-[13px] text-ps-gray">
              No {activeTab === 'Beneficiaries' ? 'beneficiary' : 'matching'} activity yet.
            </div>
          )}
        </div>
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 px-4 py-3 text-[12px] text-ps-gray sm:px-5 sm:text-[13px]">
        <span>Showing {rows.length} activity entries</span>
        <Link
          to="/transactions"
          className="flex items-center gap-1 font-medium text-ps-blue hover:underline"
        >
          View Full Ledger
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}

function PartitionCard({ dashboard }: { dashboard: import('@/features/records/api').Dashboard | undefined }) {
  const wallets = dashboard?.wallet_total ?? 0
  const beneficiaries = (dashboard?.total_paid_out ?? 0) + (dashboard?.pending_total ?? 0)
  const remaining = dashboard?.salary_balance ?? 0
  const total = Math.max(1, wallets + beneficiaries + remaining)
  const walletPct = (wallets / total) * 100
  const benPct = (beneficiaries / total) * 100
  const remPct = Math.max(0, 100 - walletPct - benPct)

  return (
    <section className="flex min-h-[430px] flex-col overflow-hidden rounded-[24px] border border-ps-line bg-gradient-to-b from-[#FAFAF9] to-white p-2 lg:h-[434px] lg:min-h-0">
      <div className="flex items-center justify-between gap-3 px-5 pt-4">
        <h2 className="text-[16px] font-semibold text-ps-ink sm:text-[18px]">Salary Partition</h2>
        <Link to="/rules" className="flex items-center gap-1 text-[13px] font-medium text-ps-blue hover:underline">
          See rules
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="relative mt-2 h-[340px] rounded-[20px] border border-ps-line bg-white sm:h-[368px]">
        <div className="absolute left-1/2 top-[21%] grid size-[188px] -translate-x-1/2 place-items-center">
          <svg viewBox="0 0 200 200" className="absolute inset-0 size-full -rotate-90">
            <circle cx="100" cy="100" r="86" fill="none" stroke="#E4E4E4" strokeWidth="14" />
            <circle
              cx="100" cy="100" r="86" fill="none" stroke="#33A7F5" strokeWidth="14"
              pathLength={100} strokeDasharray={`${walletPct} ${100 - walletPct}`} strokeDashoffset={0}
            />
            <circle
              cx="100" cy="100" r="86" fill="none" stroke="#171918" strokeWidth="14"
              pathLength={100} strokeDasharray={`${benPct} ${100 - benPct}`} strokeDashoffset={-walletPct}
            />
            <circle
              cx="100" cy="100" r="86" fill="none" stroke="#D6D6D6" strokeWidth="14"
              pathLength={100} strokeDasharray={`${remPct} ${100 - remPct}`} strokeDashoffset={-(walletPct + benPct)}
            />
          </svg>
          <div className="text-center">
            <p className="text-[12px] font-semibold text-ps-ink">Salary Remaining</p>
            <p className="mt-1 text-[24px] font-extrabold leading-none tracking-[-0.02em]">{formatNairaWhole(remaining)}</p>
            <p className="mt-2 text-[11px] font-medium text-ps-green">{Math.round(remPct)}% Left</p>
          </div>
        </div>

        <div className="absolute inset-x-5 bottom-4 grid grid-cols-2 divide-x divide-ps-line">
          <Link to="/wallets" className="group flex min-w-0 items-center gap-3 pr-3">
            <span className="h-10 w-[4px] shrink-0 rounded-full bg-ps-blue" />
            <span className="min-w-0">
              <span className="block text-[19px] font-bold leading-tight tracking-[-0.02em]">{formatNairaWhole(wallets)}</span>
              <span className="block text-[11px] text-ps-gray">Wallets</span>
            </span>
            <ChevronRight className="ml-auto size-4 shrink-0 text-ps-gray" aria-hidden="true" />
          </Link>
          <Link to="/beneficiaries" className="group flex min-w-0 items-center gap-3 pl-3">
            <span className="h-10 w-[4px] shrink-0 rounded-full bg-ps-ink" />
            <span className="min-w-0">
              <span className="block text-[19px] font-bold leading-tight tracking-[-0.02em]">{formatNairaWhole(beneficiaries)}</span>
              <span className="block text-[11px] text-ps-gray">Beneficiaries</span>
            </span>
            <ChevronRight className="ml-auto size-4 shrink-0 text-ps-gray" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  )
}

function WalletsCard({ wallets }: { wallets: Wallet[] }) {
  const shown = wallets.slice(0, 4)
  return (
    <section className="h-[240px] overflow-hidden rounded-[24px] border border-ps-line bg-white px-6 pt-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[16px] font-semibold text-ps-ink sm:text-[18px]">Wallets</h2>
        <Link to="/wallets" aria-label="View all wallets" className="text-ps-gray hover:text-ps-ink">
          <ChevronRight className="size-5" aria-hidden="true" />
        </Link>
      </div>

      {shown.length > 0 ? (
        <div className="mt-3 space-y-1">
          {shown.map((wallet) => (
            <Link
              key={wallet.id}
              to={`/wallets/${wallet.id}`}
              className={cn('flex h-[68px] items-center gap-3 rounded-[20px] px-4 transition-opacity hover:opacity-85', accentStyles[wallet.accent_color].card)}
            >
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-[8px] text-white', accentStyles[wallet.accent_color].icon)}>
                {createElement(categoryIcon(wallet.category), { className: 'size-[18px]', 'aria-hidden': true })}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-ps-ink">{wallet.name}</span>
                <span className="block text-[11px] text-ps-gray">{categoryLabels[wallet.category] ?? wallet.category}</span>
              </span>
              <span className="shrink-0 text-[15px] font-semibold tracking-[-0.01em]">{formatNairaWhole(wallet.balance)}</span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="flex h-[178px] flex-col items-center justify-center text-center">
          <p className="text-[16px] font-semibold text-ps-ink">No wallet yet</p>
          <p className="mt-1 text-[13px] leading-tight text-ps-ink">You have no wallet to display yet.</p>
          <p className="text-[13px] text-ps-ink">Create a wallet</p>
          <Link to="/wallets" className="mt-2 rounded-[8px] bg-ps-blue px-3 py-1.5 text-[12px] font-medium text-white hover:bg-ps-blue-strong">
            Create Wallet
          </Link>
        </div>
      )}
    </section>
  )
}

function SetupChecklistBanner({ kycDone, setupDone }: { kycDone: boolean; setupDone: boolean }) {
  const [open, setOpen] = useState(false)
  const steps = [
    {
      title: 'Signup Account',
      description: 'Create your Paysplit account',
      done: true,
      to: '/dashboard',
    },
    {
      title: 'Complete KYC',
      description: 'Verify using a government-issued ID',
      done: kycDone,
      to: '/onboarding',
    },
    {
      title: 'Setup Checklist',
      description: 'Add salary source and set your first rule.',
      done: setupDone,
      to: '/onboarding/setup',
    },
  ]
  const doneCount = steps.filter((step) => step.done).length
  const progress = Math.ceil((doneCount / steps.length) * 100)

  useEffect(() => {
    if (!open) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [open])

  return (
    <>
      <div className="mx-auto max-w-[1360px] px-5 pb-[52px] pt-[34px]">
        <section className="mx-0 flex min-h-[94px] flex-wrap items-center justify-between gap-4 rounded-[20px] border border-[#A9D9FF] bg-[#F7FBFF] px-5 py-4 lg:mx-10 lg:px-5">
          <div className="flex min-w-0 items-center gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-[10px] bg-[#EAF6FF] text-ps-blue">
              <FileCheck2 className="size-7" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold text-ps-blue">Complete Onboarding</span>
              <span className="mt-1 block text-[13px] leading-snug text-ps-ink">
                Verify your account to unlock splitting and get a dedicated account number
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex h-14 shrink-0 items-center gap-2 rounded-[12px] bg-ps-blue px-5 text-[14px] font-medium text-white transition-colors hover:bg-ps-blue-strong"
          >
            Complete Onboarding
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </section>
      </div>

      {open && (
        <div className="fixed inset-0 z-[60]">
          <button
            type="button"
            aria-label="Close onboarding checklist"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/40"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="onboarding-checklist-title"
            className="absolute right-6 top-6 z-10 w-[min(400px,calc(100vw-32px))] rounded-[20px] border border-ps-line bg-white p-2 shadow-[0_24px_70px_-20px_rgba(0,0,0,0.35)]"
          >
            <div className="flex items-center justify-between px-3 pb-3 pt-2">
              <h2 id="onboarding-checklist-title" className="text-[16px] font-medium text-ps-ink">
                Complete Onboarding
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close onboarding checklist"
                className="grid size-8 place-items-center rounded-full text-ps-gray hover:bg-[#F4F4F4] hover:text-ps-ink"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-[16px] border border-ps-line bg-white px-4 py-4">
              <div className="flex items-center justify-between gap-3 border-b border-[#EAEAEA] pb-3">
                <div className="min-w-0">
                  <h3 className="text-[17px] font-bold leading-tight text-ps-ink">Complete your account setup</h3>
                  <p className="mt-2 max-w-[230px] text-[11px] leading-snug text-ps-gray">
                    Verify your account to upgrade to a Tier 2. Unlock splitting and get a dedicated account number.
                  </p>
                </div>
                <ProgressRing percent={progress} />
              </div>

              <div className="mt-3 space-y-2.5">
                {steps.map((step) => (
                  <div key={step.title} className="flex items-center justify-between gap-3 rounded-[14px] border border-[#EAEAEA] px-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-medium text-[#121212]">{step.title}</p>
                      <p className="mt-0.5 truncate text-[12px] text-[#4F4E55]">{step.description}</p>
                    </div>
                    {step.done ? (
                      <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-[#F0F1F5] px-2.5 py-1.5 text-[11px] font-medium text-[#9A9BA0]">
                        <span className="grid size-4 place-items-center rounded-full bg-[#9A9BA0] text-white">
                          <svg viewBox="0 0 24 24" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="4" aria-hidden="true">
                            <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </span>
                        Done
                      </span>
                    ) : (
                      <Link
                        to={step.to}
                        onClick={() => setOpen(false)}
                        className="flex h-7 shrink-0 items-center rounded-[8px] bg-ps-blue px-3 text-[12px] font-medium text-white transition-colors hover:bg-ps-blue-strong"
                      >
                        Start
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  )
}

function ProgressRing({ percent }: { percent: number }) {
  const radius = 40
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (Math.min(100, Math.max(0, percent)) / 100) * circumference
  return (
    <div className="relative grid size-[88px] shrink-0 place-items-center">
      <svg viewBox="0 0 88 88" className="absolute inset-0 size-full -rotate-90">
        <circle cx="44" cy="44" r={radius} fill="none" stroke="#EDF8FF" strokeWidth="7" />
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke="#33A7F5"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="text-[13px] font-semibold text-ps-ink">{percent}%</span>
    </div>
  )
}
