import { useMemo, useState, type ReactNode } from 'react'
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
  HeartPulse,
  Plane,
  Plus,
  RefreshCw,
  Search,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/cn'
import { useMe } from '@/features/auth/useSession'
import {
  getIncomeProfile,
  listBeneficiaries,
  listRules,
  listWallets,
} from '@/features/destinations/api'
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

const activity: Activity[] = [
  {
    destination: 'Dec Trip Fund Wallet',
    category: 'Savings',
    date: 'Nov 21, 2025',
    status: 'Success',
    amount: '-₦850,000',
  },
  {
    destination: 'Dec Trip Fund Wallet',
    category: 'Savings',
    date: 'Nov 29, 2025',
    status: 'Success',
    amount: '+₦150,000',
  },
]

const walletRows: {
  name: string
  category: string
  amount: string
  icon: LucideIcon
  row: string
  iconBg: string
}[] = [
  {
    name: 'Dec Trip Fund',
    category: 'Vacation',
    amount: '₦220,000',
    icon: Plane,
    row: 'bg-[#EEF5F0]',
    iconBg: 'bg-[#11B01E]',
  },
  {
    name: 'Emergency Buffer',
    category: 'Emergency',
    amount: '₦220,000',
    icon: HeartPulse,
    row: 'bg-[#FFEDE8]',
    iconBg: 'bg-[#FC4F24]',
  },
  {
    name: 'Wealth Pocket',
    category: 'Investment',
    amount: '₦220,000',
    icon: Wallet,
    row: 'bg-[#F0E5FF]',
    iconBg: 'bg-[#8A38F5]',
  },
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

  const rows = useMemo(() => {
    if (activeTab === 'Beneficiaries') return []
    const base = activeTab === 'Wallets' ? activity.filter((row) => row.destination.includes('Wallet')) : activity
    const term = search.trim().toLowerCase()
    if (!term) return base
    return base.filter(
      (row) =>
        row.destination.toLowerCase().includes(term) ||
        row.category.toLowerCase().includes(term) ||
        row.date.toLowerCase().includes(term),
    )
  }, [activeTab, search])

  const exportActivity = () => {
    const rowsForCsv = [
      ['Destination', 'Category', 'Date', 'Status', 'Amount'],
      ...activity.map((row) => [row.destination, row.category, row.date, row.status, row.amount]),
    ]
    const csv = rowsForCsv.map((row) => row.map((cell) => `"${cell}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'paysplit-activity-sample.csv'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="min-h-dvh bg-ps-bg font-sans text-ps-ink">
      <TopNav mode={navMode} />

      {user && user.kyc_status !== 'approved' && (
        <div className="mx-auto w-full max-w-[1440px] px-5 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FFD7C9] bg-[#FFEDE8] px-4 py-2.5 text-[12px] text-[#C94830]">
            <span>Finish identity verification to unlock payouts.</span>
            <Link to="/onboarding" className="font-semibold underline">
              Continue verification
            </Link>
          </div>
        </div>
      )}

      <section className="relative h-[300px] overflow-hidden bg-[#0A1018]">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(60% 120% at 54% 35%, rgba(51,167,245,0.13) 0%, rgba(10,16,24,0) 60%), radial-gradient(50% 120% at 92% 78%, rgba(51,167,245,0.08) 0%, rgba(10,16,24,0) 55%)',
          }}
        />

        <div className="absolute left-1/2 top-[89px] z-10 hidden w-[330px] -translate-x-1/2 lg:block">
          <div className="absolute left-[14px] top-[14px] h-[190px] w-[330px] rounded-[14px] border border-white/5 bg-[#0D1A26]" />
          <div className="relative h-[190px] rounded-[14px] border border-[#1B2B39] bg-gradient-to-br from-[#0B141E] to-[#0E1B27] p-5 shadow-[0_28px_50px_-24px_rgba(0,0,0,0.8)]">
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

        <div className="pointer-events-none relative mx-auto flex h-full max-w-[1440px] flex-col justify-end px-5 pb-8 lg:px-9 lg:pb-9">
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

        <div className="absolute bottom-[84px] right-9 hidden items-center gap-3 lg:flex">
          <button
            type="button"
            onClick={exportActivity}
            className="flex h-[44px] items-center gap-2 rounded-[10px] border border-white/15 bg-white/5 px-5 text-[14px] font-medium text-white transition-colors hover:bg-white/10"
          >
            Export
            <Download className="size-4" aria-hidden="true" />
          </button>
          <Link
            to="/wallets"
            className="flex h-[44px] items-center gap-2 rounded-[10px] bg-ps-blue px-5 text-[14px] font-semibold text-white transition-colors hover:bg-ps-blue-strong"
          >
            <Plus className="size-4" aria-hidden="true" />
            Create Wallet
          </Link>
        </div>
      </section>

      <section className="mx-auto grid max-w-[1440px] grid-cols-1 gap-4 px-5 pt-6 sm:grid-cols-2 lg:grid-cols-[440px_repeat(3,minmax(0,1fr))] lg:gap-5">
        <div className="flex flex-col justify-center px-4 py-2 sm:col-span-2 lg:col-span-1 lg:py-0">
          <p className="text-[15px] text-ps-ink sm:text-[16px]">Salary Account Balance</p>
          <div className="mt-2 flex items-center gap-3">
            <p className="text-[34px] font-extrabold leading-none tracking-[-0.02em] sm:text-[42px]">
              {balanceVisible ? '₦850,000' : '₦••••••'}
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
          <p className="mt-2 text-[13px]">
            <span className="text-ps-gray">****2345 {accountName}</span>{' '}
            <Link to="/settings" className="ml-2 font-medium text-ps-blue hover:underline">
              View Account Details
            </Link>
          </p>
        </div>

        <StatCard
          to="/splits"
          title="Split Allocation"
          value="₦612,500"
          left="6 Split running"
          right={
            <span className="flex items-center gap-1 font-medium text-ps-green">
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
              72% of Salary
            </span>
          }
        />
        <StatCard
          to="/wallets"
          title="Total in Wallets"
          value="₦1,610,000"
          left="Active wallets"
          right="4 Target wallets"
        />
        <StatCard
          to="/splits"
          title="Expected Next Split Run"
          value="Nov 25, 2026"
          left="Fund Status:"
          right={
            <span className="rounded-[4px] bg-[#FFEDE8] px-2 py-0.5 text-[11px] font-medium text-ps-red">
              Unavailable
            </span>
          }
        />
      </section>

      <main className="mx-auto mt-8 w-full max-w-[1440px] px-5 lg:mt-[75px]">
        <div className="rounded-[28px] border border-ps-line bg-white p-4 sm:p-5 lg:rounded-[32px]">
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_412px]">
            <div className="flex min-w-0 flex-col gap-5">
              <section className="flex flex-1 flex-col px-1 pt-[18px] sm:px-5">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                  <div>
                    <h2 className="text-[16px] font-semibold text-ps-ink sm:text-[18px]">
                      Salary Allocation &amp; Split Cash Flow
                    </h2>
                    <div className="mt-3 flex flex-wrap items-baseline gap-2.5">
                      <p className="text-[28px] font-extrabold leading-none tracking-[-0.02em] sm:text-[32px]">
                        ₦850,000
                      </p>
                      <span className="text-[13px] font-medium text-ps-green">+18%</span>
                      <span className="text-[13px] text-ps-gray">from last month</span>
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

                <CashFlowChart />
              </section>

              <ActivityCard
                rows={rows}
                activeTab={activeTab}
                onTabChange={setActiveTab}
                search={search}
                onSearchChange={setSearch}
              />
            </div>

            <div className="flex flex-col gap-5">
              {!hideSetupChecklist && <SetupChecklistCard />}
              <PartitionCard />
              <WalletsCard />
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
    <section className="flex h-[273px] flex-col overflow-hidden rounded-[20px] border border-ps-line bg-[#F9F9F9]">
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
          <div className="flex h-9 items-center rounded-[8px] border border-ps-line bg-white p-0.5">
            {tabs.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => onTabChange(tab)}
                className={cn(
                  'h-8 rounded-[6px] px-3 text-[11px] transition-colors sm:px-3.5 sm:text-[12px]',
                  activeTab === tab ? 'bg-ps-ink text-white' : 'text-ps-gray hover:text-ps-ink',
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
        <span>Showing 5 of 7 activity entries</span>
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

function PartitionCard() {
  return (
    <section className="flex min-h-[430px] flex-col rounded-[24px] border border-ps-line bg-gradient-to-b from-[#FAFAF9] to-white p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[16px] font-semibold text-ps-ink sm:text-[18px]">Salary Partition</h2>
        <Link
          to="/rules"
          className="flex items-center gap-1 text-[13px] font-medium text-ps-blue hover:underline"
        >
          See rules
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-2 flex h-[300px] items-center justify-center rounded-[20px] border border-ps-line bg-white">
        <div className="relative grid size-[200px] place-items-center">
          <svg viewBox="0 0 200 200" className="absolute inset-0 size-full -rotate-90">
            <circle cx="100" cy="100" r="86" fill="none" stroke="#E4E4E4" strokeWidth="14" />
            <circle
              cx="100"
              cy="100"
              r="86"
              fill="none"
              stroke="#33A7F5"
              strokeWidth="14"
              pathLength={100}
              strokeDasharray="65 35"
              strokeDashoffset={-30.83}
            />
            <circle
              cx="100"
              cy="100"
              r="86"
              fill="none"
              stroke="#171918"
              strokeWidth="14"
              pathLength={100}
              strokeDasharray="17 83"
              strokeDashoffset={-95.83}
            />
            <circle
              cx="100"
              cy="100"
              r="70"
              fill="none"
              stroke="#D6D6D6"
              strokeWidth="1"
              strokeDasharray="3 4"
            />
          </svg>
          <div className="text-center">
            <p className="text-[12px] font-semibold text-ps-ink">Salary Remaining</p>
            <p className="mt-1 text-[24px] font-extrabold leading-none tracking-[-0.02em]">₦237,500</p>
            <p className="mt-2 text-[11px] font-medium text-ps-green">28% Left</p>
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 divide-x divide-ps-line">
        <Link to="/wallets" className="group flex min-w-0 items-center gap-3 pr-3">
          <span className="h-10 w-[4px] shrink-0 rounded-full bg-ps-blue" />
          <span className="min-w-0">
            <span className="block text-[19px] font-bold leading-tight tracking-[-0.02em]">₦477,500</span>
            <span className="block text-[11px] text-ps-gray">Wallets</span>
          </span>
          <ChevronRight className="ml-auto size-4 shrink-0 text-ps-gray" aria-hidden="true" />
        </Link>
        <Link to="/beneficiaries" className="group flex min-w-0 items-center gap-3 pl-3">
          <span className="h-10 w-[4px] shrink-0 rounded-full bg-ps-ink" />
          <span className="min-w-0">
            <span className="block text-[19px] font-bold leading-tight tracking-[-0.02em]">₦135,000</span>
            <span className="block text-[11px] text-ps-gray">Beneficiaries</span>
          </span>
          <ChevronRight className="ml-auto size-4 shrink-0 text-ps-gray" aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}

function WalletsCard() {
  return (
    <section className="rounded-[24px] border border-ps-line bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[16px] font-semibold text-ps-ink sm:text-[18px]">Wallets</h2>
        <Link to="/wallets" aria-label="View all wallets" className="text-ps-gray hover:text-ps-ink">
          <ChevronRight className="size-5" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-4 space-y-2.5">
        {walletRows.map((wallet) => {
          const Icon = wallet.icon
          return (
            <Link
              key={wallet.name}
              to="/wallets"
              className={cn(
                'flex items-center gap-3 rounded-[12px] px-3 py-2.5 transition-opacity hover:opacity-85',
                wallet.row,
              )}
            >
              <span className={cn('grid size-9 shrink-0 place-items-center rounded-[8px] text-white', wallet.iconBg)}>
                <Icon className="size-[18px]" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-ps-ink">{wallet.name}</span>
                <span className="block text-[11px] text-ps-gray">{wallet.category}</span>
              </span>
              <span className="shrink-0 text-[15px] font-semibold tracking-[-0.01em]">{wallet.amount}</span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}

function SetupChecklistCard() {
  const { data: user } = useMe()
  const incomeQuery = useQuery({ queryKey: ['income-profile'], queryFn: getIncomeProfile })
  const walletsQuery = useQuery({ queryKey: ['wallets'], queryFn: async () => (await listWallets()).wallets })
  const beneficiariesQuery = useQuery({
    queryKey: ['beneficiaries'],
    queryFn: async () => (await listBeneficiaries()).beneficiaries,
  })
  const rulesQuery = useQuery({ queryKey: ['rules'], queryFn: async () => (await listRules()).rules })

  const kycDone = user?.kyc_status === 'approved'
  const setupDone =
    Boolean(incomeQuery.data?.income_profile) &&
    (walletsQuery.data?.length ?? 0) > 0 &&
    (beneficiariesQuery.data?.length ?? 0) > 0 &&
    (rulesQuery.data?.length ?? 0) > 0

  if (kycDone && setupDone) return null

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

  return (
    <section className="rounded-[24px] bg-[#F9F9F9] p-2">
      <div className="flex items-center justify-between gap-3 px-3.5 pb-2 pt-2.5">
        <h2 className="text-[16px] font-semibold text-ps-ink sm:text-[18px]">Complete Onboarding</h2>
        <Link to="/rules" className="flex items-center gap-1 text-[12px] font-medium text-ps-blue hover:underline">
          See rules
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="rounded-[20px] bg-white px-5 py-5">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[13px] text-ps-gray">You are almost there,</p>
            <p className="mt-0.5 text-[17px] font-bold leading-snug text-ps-ink">Complete your account setup</p>
            <p className="mt-2 text-[11px] leading-relaxed text-ps-gray">
              Verify your account to upgrade to a Tier 2. Unlock splitting and get a dedicated account number.
            </p>
          </div>
          <ProgressRing percent={progress} />
        </div>

        <div className="mt-5 divide-y divide-[#EAEAEA] border-t border-[#EAEAEA]">
          {steps.map((step) => (
            <div key={step.title} className="flex items-center justify-between gap-3 py-3.5">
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
  )
}

function ProgressRing({ percent }: { percent: number }) {
  const radius = 32
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (Math.min(100, Math.max(0, percent)) / 100) * circumference
  return (
    <div className="relative grid size-[84px] shrink-0 place-items-center">
      <svg viewBox="0 0 84 84" className="absolute inset-0 size-full -rotate-90">
        <circle cx="42" cy="42" r={radius} fill="none" stroke="#EDF8FF" strokeWidth="7" />
        <circle
          cx="42"
          cy="42"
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
