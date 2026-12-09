import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  Copy,
  Home,
  Plane,
  Plus,
  Shield,
  SlidersHorizontal,
} from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { buttonClasses } from '@/components/ui/buttonStyles'
import { Badge } from '@/components/ui/Badge'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Progress } from '@/components/ui/Progress'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/Table'
import { formatNaira } from '@/lib/money'

const salary = 185_000_000
const balance = 125_000_000
const allocated = 61_000_000
const remaining = 124_000_000

const wallets = [
  {
    name: 'Emergency fund',
    category: 'Emergency',
    icon: Shield,
    balance: 32_000_000,
    target: 50_000_000,
  },
  {
    name: 'Rent 2027',
    category: 'Rent',
    icon: Home,
    balance: 45_000_000,
    target: 90_000_000,
  },
  {
    name: 'Lisbon trip',
    category: 'Travel',
    icon: Plane,
    balance: 7_500_000,
    target: null,
  },
]

const nextSplit = [
  { name: 'Rent 2027', detail: '30% of salary', amount: 55_500_000, icon: Home },
  { name: 'Emergency fund', detail: '10% of salary', amount: 18_500_000, icon: Shield },
  { name: 'Mum', detail: 'Fixed · Family', amount: 15_000_000, icon: ArrowUpRight },
  { name: 'Transport wallet', detail: 'Fixed · Bills', amount: 10_000_000, icon: SlidersHorizontal },
]

const activity = [
  {
    date: '28 Nov',
    detail: 'Salary received',
    meta: 'Monnify · Salary account',
    type: 'Inflow',
    amount: salary,
    tone: 'success' as const,
    status: 'Successful',
  },
  {
    date: '28 Nov',
    detail: 'Transfer to Adebayo Okafor',
    meta: 'GTBank · Family',
    type: 'Transfer',
    amount: -15_000_000,
    tone: 'warning' as const,
    status: 'Pending',
  },
  {
    date: '28 Nov',
    detail: 'Emergency fund',
    meta: 'Wallet allocation',
    type: 'Allocation',
    amount: 18_500_000,
    tone: 'brand' as const,
    status: 'Successful',
  },
  {
    date: '28 Nov',
    detail: 'Rent 2027',
    meta: 'Wallet allocation',
    type: 'Allocation',
    amount: 55_500_000,
    tone: 'brand' as const,
    status: 'Successful',
  },
]

const setupItems = [
  {
    title: 'Verify your identity',
    detail: 'BVN and liveness approved',
    done: true,
    href: '/settings',
  },
  {
    title: 'Set your salary day',
    detail: 'Expected on the 25th',
    done: true,
    href: '/settings',
  },
  {
    title: 'Add a savings wallet',
    detail: 'Give every goal its own account',
    done: false,
    href: '/wallets',
  },
  {
    title: 'Create your first rule',
    detail: 'Choose where each salary goes',
    done: false,
    href: '/rules',
  },
]

export function DashboardPage() {
  const [copied, setCopied] = useState(false)

  const copyAccount = async () => {
    try {
      await navigator.clipboard.writeText('2100000118')
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Wednesday, 9 December"
        title="Good morning, Ada."
        description="Your salary lands in your dedicated account, then PaySplit moves it where you planned."
        actions={
          <>
            <Badge tone="outline" className="mr-1 hidden sm:inline-flex">
              Preview data
            </Badge>
            <Link to="/splits" className={buttonClasses({ variant: 'secondary', size: 'md' })}>
              <ArrowRight className="size-4" aria-hidden="true" />
              Run a split
            </Link>
            <Link to="/rules" className={buttonClasses({ variant: 'primary', size: 'md' })}>
              <Plus className="size-4" aria-hidden="true" />
              New rule
            </Link>
          </>
        }
      />

      <div className="mt-7 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section aria-label="Salary account" className="lg:col-span-7">
          <div className="salary-card-bg relative overflow-hidden rounded-3xl bg-brand p-6 text-white shadow-[0_24px_48px_-32px_rgb(10_68_52/0.9)] sm:p-7">
            <div className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full border border-white/10" />
            <div className="pointer-events-none absolute -bottom-24 right-8 size-48 rounded-full border border-white/10" />

            <div className="relative flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-2xs font-bold uppercase tracking-[0.15em] text-white/60">
                  Salary account
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/12 px-2 py-0.5 text-2xs font-semibold text-white">
                  <span className="size-1.5 rounded-full bg-[#7ee2b8]" />
                  Active
                </span>
              </div>
              <Badge tone="outline" className="border-white/25 text-white/80">
                Wema Bank
              </Badge>
            </div>

            <p className="relative mt-7 text-xs font-medium text-white/60">Available balance</p>
            <p className="relative mt-1 font-display text-[2.9rem] leading-none tracking-[-0.01em] sm:text-[3.6rem]">
              {formatNaira(balance)}
            </p>

            <div className="relative mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              <button
                type="button"
                onClick={copyAccount}
                className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-semibold text-white/85 transition-colors hover:bg-white/15 hover:text-white"
              >
                <span className="tabular tracking-[0.06em]">210****118</span>
                {copied ? (
                  <Check className="size-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="size-3.5" aria-hidden="true" />
                )}
                <span className="sr-only">{copied ? 'Account number copied' : 'Copy account number'}</span>
              </button>
              <span className="inline-flex items-center gap-1.5 text-xs text-white/65">
                <CalendarDays className="size-3.5" aria-hidden="true" />
                Next salary expected 25 Dec
              </span>
            </div>

            <div className="relative mt-7 grid grid-cols-2 gap-4 border-t border-white/12 pt-5">
              <div>
                <p className="text-2xs font-semibold uppercase tracking-[0.12em] text-white/45">
                  Salary this month
                </p>
                <p className="tabular mt-1 text-sm font-bold">{formatNaira(salary)}</p>
              </div>
              <div>
                <p className="text-2xs font-semibold uppercase tracking-[0.12em] text-white/45">
                  Already allocated
                </p>
                <p className="tabular mt-1 text-sm font-bold">{formatNaira(allocated)}</p>
              </div>
            </div>
          </div>
        </section>

        <section aria-label="Monthly summary" className="lg:col-span-5">
          <Card className="h-full">
            <CardHeader
              title="This month"
              description="November salary cycle"
              action={<Badge tone="brand">33% allocated</Badge>}
            />
            <CardContent className="space-y-4">
              <div className="rounded-2xl bg-brand-tint/70 p-4">
                <p className="text-2xs font-bold uppercase tracking-[0.12em] text-muted">
                  Remaining in salary account
                </p>
                <p className="tabular mt-1 font-display text-[2rem] leading-none text-ink">
                  {formatNaira(remaining)}
                </p>
                <Progress
                  value={(allocated / salary) * 100}
                  label="Allocated to wallets and people"
                  className="mt-4"
                />
              </div>

              <dl className="space-y-3">
                <SummaryRow label="Salary received" value={formatNaira(salary)} />
                <SummaryRow label="Moved to wallets" value={formatNaira(46_000_000)} />
                <SummaryRow label="Sent to beneficiaries" value={formatNaira(15_000_000)} />
                <SummaryRow label="Service fees" value="₦0.00" muted />
              </dl>
            </CardContent>
            <div className="border-t border-line px-5 py-3.5">
              <Link
                to="/transactions"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:text-brand-strong"
              >
                See every transaction
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          </Card>
        </section>

        <section aria-label="Next split" className="lg:col-span-7">
          <Card>
            <CardHeader
              title="Next split"
              description="What happens when your next salary lands"
              action={
                <Link
                  to="/rules"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:text-brand-strong"
                >
                  Edit rules
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </Link>
              }
            />
            <CardContent className="pt-4">
              <ul className="divide-y divide-line/80">
                {nextSplit.map((item) => {
                  const Icon = item.icon
                  return (
                    <li key={item.name} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[0.8125rem] font-bold text-ink">{item.name}</p>
                        <p className="truncate text-2xs text-muted">{item.detail}</p>
                      </div>
                      <p className="tabular text-[0.8125rem] font-bold text-ink">
                        {formatNaira(item.amount)}
                      </p>
                    </li>
                  )
                })}
              </ul>
            </CardContent>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-brand-tint/40 px-5 py-3.5">
              <span className="text-xs text-muted">
                Requested <span className="tabular font-semibold text-ink">{formatNaira(99_000_000)}</span> ·
                remainder{' '}
                <span className="tabular font-semibold text-brand">{formatNaira(salary - 99_000_000)}</span>
              </span>
              <span className="text-2xs text-muted">Priority 1 runs first</span>
            </div>
          </Card>
        </section>

        <section aria-label="Setup checklist" className="lg:col-span-5">
          <Card className="h-full">
            <CardHeader
              title="Finish setting up"
              description="Two steps left to finish your profile"
              action={<Badge tone="accent">2 of 4</Badge>}
            />
            <CardContent className="pt-4">
              <Progress value={50} label="Setup progress" className="mb-4" />
              <ul className="space-y-1">
                {setupItems.map((item) => (
                  <li key={item.title}>
                    <Link
                      to={item.href}
                      className="group flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-brand-tint/60"
                    >
                      {item.done ? (
                        <CheckCircle2 className="size-[1.15rem] shrink-0 text-success" aria-hidden="true" />
                      ) : (
                        <Circle className="size-[1.15rem] shrink-0 text-line-strong" aria-hidden="true" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span
                          className={
                            item.done
                              ? 'block text-[0.8125rem] font-semibold text-muted line-through decoration-line-strong'
                              : 'block text-[0.8125rem] font-bold text-ink'
                          }
                        >
                          {item.title}
                        </span>
                        <span className="block text-2xs text-muted">{item.detail}</span>
                      </span>
                      {!item.done && (
                        <ChevronRight
                          className="size-4 text-muted transition-transform group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </section>

        <section aria-label="Wallets" className="lg:col-span-12">
          <div className="mb-3 flex items-center justify-between gap-4">
            <h2 className="text-sm font-bold text-ink">Your wallets</h2>
            <Link
              to="/wallets"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:text-brand-strong"
            >
              Manage wallets
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {wallets.map((wallet) => {
              const Icon = wallet.icon
              const pct = wallet.target ? (wallet.balance / wallet.target) * 100 : null
              return (
                <Link
                  key={wallet.name}
                  to="/wallets"
                  className="group rounded-2xl border border-line bg-surface p-5 shadow-card transition-colors hover:border-brand/30 hover:bg-brand-tint/30"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand">
                      <Icon className="size-[1.15rem]" aria-hidden="true" />
                    </span>
                    <Badge tone="neutral">{wallet.category}</Badge>
                  </div>
                  <p className="mt-4 text-[0.8125rem] font-bold text-ink">{wallet.name}</p>
                  <p className="tabular mt-1 font-display text-[1.6rem] leading-none text-ink">
                    {formatNaira(wallet.balance)}
                  </p>
                  <div className="mt-4">
                    {pct !== null && wallet.target ? (
                      <Progress
                        value={pct}
                        label={`Target ${formatNaira(wallet.target, { compact: true })}`}
                      />
                    ) : (
                      <p className="text-2xs text-muted">No target · save at your pace</p>
                    )}
                  </div>
                </Link>
              )
            })}
          </div>
        </section>

        <section aria-label="Recent activity" className="lg:col-span-12">
          <Card>
            <CardHeader
              title="Recent activity"
              description="Salary, allocations and transfers"
              action={
                <Link
                  to="/transactions"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:text-brand-strong"
                >
                  View all
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              }
            />
            <div className="mt-3">
              <Table>
                <THead>
                  <TR className="hover:bg-transparent">
                    <TH>Date</TH>
                    <TH>Detail</TH>
                    <TH className="hidden sm:table-cell">Type</TH>
                    <TH className="text-right">Amount</TH>
                    <TH className="text-right">Status</TH>
                  </TR>
                </THead>
                <TBody>
                  {activity.map((row) => (
                    <TR key={row.detail}>
                      <TD className="whitespace-nowrap text-xs text-muted">{row.date}</TD>
                      <TD>
                        <p className="font-semibold text-ink">{row.detail}</p>
                        <p className="text-2xs text-muted">{row.meta}</p>
                      </TD>
                      <TD className="hidden sm:table-cell">
                        <Badge tone={row.type === 'Inflow' ? 'success' : row.type === 'Transfer' ? 'warning' : 'brand'}>
                          {row.type}
                        </Badge>
                      </TD>
                      <TD
                        className={
                          row.amount > 0
                            ? 'tabular whitespace-nowrap text-right font-bold text-success'
                            : 'tabular whitespace-nowrap text-right font-bold text-ink'
                        }
                      >
                        {row.amount > 0 ? '+' : '−'}
                        {formatNaira(Math.abs(row.amount))}
                      </TD>
                      <TD className="text-right">
                        <Badge tone={row.status === 'Successful' ? 'success' : 'warning'} dot>
                          {row.status}
                        </Badge>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
            <div className="border-t border-line px-5 py-3 text-2xs text-muted">
              Sample activity from the previous salary cycle.
            </div>
          </Card>
        </section>
      </div>
    </>
  )
}

function SummaryRow({
  label,
  value,
  muted,
}: {
  label: string
  value: string
  muted?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-3 text-[0.8125rem]">
      <dt className="text-muted">{label}</dt>
      <dd className={muted ? 'tabular font-semibold text-muted' : 'tabular font-bold text-ink'}>{value}</dd>
    </div>
  )
}
