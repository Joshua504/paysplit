import { useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  CirclePause,
  CirclePlay,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  UsersRound,
  Wallet as WalletIcon,
} from 'lucide-react'
import { TopNav } from '@/features/dashboard/TopNav'
import { ApiError } from '@/lib/api'
import { formatNairaWhole, koboToPlain, parseNairaToKobo } from '@/lib/money'
import { cn } from '@/lib/cn'
import {
  activateRule,
  createRule,
  deleteRule,
  getIncomeProfile,
  listBeneficiaries,
  listRules,
  listWallets,
  pauseRule,
  updateRule,
  type Beneficiary,
  type Rule,
  type Wallet,
} from '@/features/destinations/api'
import {
  DestinationDialog,
  DialogButton,
  DestinationField,
  DestinationSelect,
  EmptyPanel,
  formatDateTime,
  PillTabs,
} from '@/features/destinations/ui'

const ruleColors = ['#33A7F5', '#33F5F1', '#171918', '#0C466D', '#8A38F5', '#FC4F24', '#0F9523', '#E7B54A']
type RuleDestination = { type: 'wallet' | 'beneficiary'; id: string }
type RuleRouteState = { createRule?: boolean; destinationType?: 'wallet' | 'beneficiary'; destinationId?: string }

export function RulesPage() {
  const queryClient = useQueryClient()
  const location = useLocation()
  const navigate = useNavigate()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Rule | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Rule | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'active' | 'paused' | 'draft'>('all')
  const [page, setPage] = useState(0)
  const [selectedRules, setSelectedRules] = useState<string[]>([])

  const rulesQuery = useQuery({ queryKey: ['rules'], queryFn: async () => (await listRules()).rules })
  const incomeQuery = useQuery({ queryKey: ['income-profile'], queryFn: getIncomeProfile })
  const walletsQuery = useQuery({ queryKey: ['wallets'], queryFn: async () => (await listWallets()).wallets })
  const beneficiariesQuery = useQuery({
    queryKey: ['beneficiaries'],
    queryFn: async () => (await listBeneficiaries()).beneficiaries,
  })

  const rules = useMemo(() => rulesQuery.data ?? [], [rulesQuery.data])
  const wallets = walletsQuery.data ?? []
  const beneficiaries = beneficiariesQuery.data ?? []
  const baseline = incomeQuery.data?.income_profile?.monthly_amount ?? 0
  const routeState = location.state as RuleRouteState | null
  const routeDestination = routeState?.createRule && routeState.destinationType && routeState.destinationId
    ? { type: routeState.destinationType, id: routeState.destinationId }
    : null

  const activeRules = useMemo(() => rules.filter((rule) => rule.status === 'active'), [rules])
  const allocated = activeRules.reduce((sum, rule) => sum + allocationOf(rule, baseline), 0)
  const cappedAllocated = Math.min(baseline, allocated)
  const remainder = Math.max(0, baseline - cappedAllocated)
  const progress = baseline > 0 ? Math.round((cappedAllocated / baseline) * 100) : 0

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return rules.filter((rule) => {
      if (filter !== 'all' && rule.status !== filter) return false
      if (!term) return true
      return (
        rule.name.toLowerCase().includes(term) ||
        rule.destination_name.toLowerCase().includes(term) ||
        rule.destination_type.includes(term)
      )
    })
  }, [filter, rules, search])
  const pageSize = 5
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const visibleRows = rows.slice(page * pageSize, (page + 1) * pageSize)

  const openCreate = () => {
    setEditing(null)
    setModalOpen(true)
  }

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['rules'] })
  }

  return (
    <div className="min-h-dvh bg-[#FBFDFF]">
      <TopNav active="Split Rules" />

      <div className="mx-auto w-full max-w-[1440px] px-5 pt-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[26px] font-normal tracking-[-0.01em] text-[#171918]">Split Rules</h1>
            <p className="mt-1 flex items-center gap-1.5 text-[13px]">
              <Link to="/dashboard" className="font-medium text-[#33A7F5] hover:underline">
                Dashboard
              </Link>
              <span className="text-[#BEC2CC]">/</span>
              <span className="text-[#6F7472]">Split Rules</span>
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={openCreate}
              className="flex h-10 items-center gap-1.5 rounded-[10px] bg-[#33A7F5] px-4 text-[14px] font-medium text-white transition-colors hover:bg-[#1E9AE8]"
            >
              <Plus className="size-4" aria-hidden="true" />
              Add New Rule
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto mt-5 w-full max-w-[1440px] px-5 pb-12">
        <section className="rounded-[32px] border border-[#E4E4E4] bg-white p-5 sm:p-6">
          <div className="rounded-[20px] bg-gradient-to-b from-[#EAF6FF] to-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[12px] text-[#555653]">Monthly Salary Baseline</p>
                <p className="mt-1 text-[28px] font-semibold leading-none tracking-[-0.02em] text-[#171918]">
                  {baseline ? formatNairaWhole(baseline) : 'Not set'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-6 sm:flex sm:gap-12">
                <div>
                  <p className="text-[12px] text-[#555653]">Total Allocated</p>
                  <p className="mt-1 text-[18px] font-medium text-[#171918]">{formatNairaWhole(allocated)}</p>
                </div>
                <div>
                  <p className="text-[12px] text-[#555653]">Spend Account Remainder</p>
                  <p className="mt-1 text-[18px] font-medium text-[#0F9523]">{formatNairaWhole(remainder)}</p>
                </div>
              </div>
            </div>

            <div className="mt-6">
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-[#696969]">
                  Allocation Progress: <span className="font-medium text-[#121212]">{progress}% of Salary</span>
                </span>
                <span className="text-[#696969]">{formatNairaWhole(remainder)} unallocated</span>
              </div>
              <div className="mt-2 flex h-[18px] w-full overflow-hidden rounded-full bg-[#ECECEC]">
                {baseline > 0 &&
                  activeRules.map((rule, index) => {
                    const amount = allocationOf(rule, baseline)
                    if (amount <= 0) return null
                    return (
                      <span
                        key={rule.id}
                        title={`${rule.name} · ${formatNairaWhole(amount)}`}
                        style={{
                          width: `${(amount / baseline) * 100}%`,
                          backgroundColor: ruleColors[index % ruleColors.length],
                        }}
                        className="shrink-0"
                      />
                    )
                  })}
                <span className="flex-1 bg-[#D7D7D7]" />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
                {activeRules.map((rule, index) => (
                  <span key={rule.id} className="flex items-center gap-2 text-[12px] text-[#171918]">
                    <span
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: ruleColors[index % ruleColors.length] }}
                    />
                    {rule.name}
                  </span>
                ))}
                <span className="flex items-center gap-2 text-[12px] text-[#171918]">
                  <span className="size-2.5 rounded-full bg-[#D7D7D7]" />
                  Spend Balance
                </span>
              </div>
            </div>
          </div>

          <div className="mt-6 rounded-[24px] bg-[#F9F9F9] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[18px] font-medium text-[#171918]">All Salary Rules</h2>
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="flex h-10 w-[200px] items-center gap-2 rounded-[10px] border border-[#E4E4E4] bg-white px-3">
                  <Search className="size-4 shrink-0 text-[#6F7472]" aria-hidden="true" />
                  <input
                    value={search}
                    placeholder="Search"
                    aria-label="Search rules"
                    onChange={(event) => {
                      setSearch(event.target.value)
                      setPage(0)
                    }}
                    className="min-w-0 flex-1 bg-transparent text-[13px] text-[#171918] outline-none placeholder:text-[#A0A5A3]"
                  />
                </label>
                <PillTabs
                  value={filter}
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'active', label: 'Active' },
                    { value: 'paused', label: 'Paused' },
                  ]}
                  onChange={(next) => {
                    setFilter(next)
                    setPage(0)
                  }}
                  className="[&_button]:h-7 [&_button]:px-3 [&_button]:text-[12px]"
                />
              </div>
            </div>

            <div className="mt-4 overflow-x-auto rounded-[16px] bg-white">
              <div className="min-w-[900px]">
                <div className="grid grid-cols-[28px_minmax(0,1.2fr)_minmax(0,1.2fr)_110px_145px_145px_76px] items-center gap-2 border-b border-[#E4E4E4] bg-[#F9F9F9] px-3 py-3 text-[11px] text-[#6F7472] sm:px-4">
                  <input
                    type="checkbox"
                    aria-label="Select all rules"
                    checked={visibleRows.length > 0 && visibleRows.every((rule) => selectedRules.includes(rule.id))}
                    onChange={(event) => setSelectedRules((current) => event.target.checked
                      ? Array.from(new Set([...current, ...visibleRows.map((rule) => rule.id)]))
                      : current.filter((id) => !visibleRows.some((rule) => rule.id === id)))}
                    className="size-3.5 accent-[#33A7F5]"
                  />
                  <span>Rule Name</span>
                  <span>Destination</span>
                  <span>Method</span>
                  <span>Date Created</span>
                  <span>Allocated This Month</span>
                  <span className="text-right">Action</span>
                </div>

                {visibleRows.map((rule) => (
                  <div
                    key={rule.id}
                    className="grid grid-cols-[28px_minmax(0,1.2fr)_minmax(0,1.2fr)_110px_145px_145px_76px] items-center gap-2 border-b border-[#EFEFEF] px-3 py-3 text-[12px] last:border-0 sm:px-4"
                  >
                    <input
                      type="checkbox"
                      aria-label={`Select ${rule.name}`}
                      checked={selectedRules.includes(rule.id)}
                      onChange={(event) => setSelectedRules((current) => event.target.checked
                        ? [...current, rule.id]
                        : current.filter((id) => id !== rule.id))}
                      className="size-3.5 accent-[#33A7F5]"
                    />
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-medium text-[#171918]">{rule.name}</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[#171918]">{rule.destination_name}</span>
                    </span>
                    <span className="text-[#171918]">
                      {rule.method === 'percentage' ? `${rule.value / 100}%` : formatNairaWhole(rule.value)}
                    </span>
                    <span className="whitespace-nowrap text-[#303330]">{formatDateTime(rule.created_at)}</span>
                    <span className="font-semibold text-[#171918]">
                      {rule.status === 'active' ? formatNairaWhole(allocationOf(rule, baseline)) : '—'}
                    </span>
                    <span className="flex items-center justify-end gap-2.5 text-[#6F7472]">
                      {rule.status === 'active' ? (
                        <RuleAction label={`Pause ${rule.name}`} onClick={() => pauseRule(rule.id).then(refresh)}>
                          <CirclePause className="size-4" aria-hidden="true" />
                        </RuleAction>
                      ) : (
                        <RuleAction label={`Activate ${rule.name}`} onClick={() => activateRule(rule.id).then(refresh)}>
                          <CirclePlay className="size-4" aria-hidden="true" />
                        </RuleAction>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(rule)
                          setModalOpen(true)
                        }}
                        aria-label={`Edit ${rule.name}`}
                        className="hover:text-[#171918]"
                      >
                        <Pencil className="size-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(rule)}
                        aria-label={`Delete ${rule.name}`}
                        className="text-[#E65D48] hover:text-[#B42318]"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    </span>
                  </div>
                ))}
              </div>

              {!rulesQuery.isLoading && rows.length === 0 && (
                <div className="p-4">
                  <EmptyPanel
                    icon={<SlidersHorizontal className="size-5" />}
                    title={rules.length === 0 ? 'No split rules yet' : 'No rules match this filter'}
                    description={
                      rules.length === 0
                        ? 'A rule decides how much of each salary goes to a wallet or beneficiary.'
                        : 'Try a different search or status.'
                    }
                    action={
                      rules.length === 0 ? (
                        <button
                          type="button"
                          onClick={openCreate}
                          className="flex h-10 items-center gap-1.5 rounded-[10px] bg-[#33A7F5] px-4 text-[14px] font-medium text-white hover:bg-[#1E9AE8]"
                        >
                          <Plus className="size-4" aria-hidden="true" />
                          Add your first rule
                        </button>
                      ) : undefined
                    }
                  />
                </div>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between text-[11px] text-[#808080]">
              <p>Showing {visibleRows.length} of {rows.length} activity entries</p>
              {pageCount > 1 && (
                <nav aria-label="Split rule pages" className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Previous page"
                    disabled={page === 0}
                    onClick={() => setPage((current) => Math.max(0, current - 1))}
                    className="grid size-7 place-items-center rounded-full text-[#6F7472] hover:bg-white disabled:opacity-40"
                  >
                    <ChevronLeft className="size-4" aria-hidden="true" />
                  </button>
                  <span>{page + 1} / {pageCount}</span>
                  <button
                    type="button"
                    aria-label="Next page"
                    disabled={page >= pageCount - 1}
                    onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
                    className="grid size-7 place-items-center rounded-full bg-[#F2F2F2] text-[#171918] hover:bg-[#E9E9E9] disabled:opacity-40"
                  >
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </button>
                </nav>
              )}
            </div>
          </div>
        </section>
      </div>

      <RuleModal
        open={modalOpen || Boolean(routeDestination)}
        rule={editing}
        wallets={wallets}
        beneficiaries={beneficiaries}
        baseline={baseline}
        initialDestination={routeDestination}
        onClose={() => {
          setModalOpen(false)
          setEditing(null)
          if (routeDestination) navigate(location.pathname, { replace: true, state: null })
        }}
      />

      {deleteTarget && (
        <DeleteRuleDialog
          rule={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={() => {
            setDeleteTarget(null)
            refresh()
          }}
        />
      )}
    </div>
  )
}

function RuleAction({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => Promise<unknown>
  children: ReactNode
}) {
  const mutation = useMutation({ mutationFn: onClick })
  return (
    <button
      type="button"
      onClick={() => mutation.mutate()}
      disabled={mutation.isPending}
      aria-label={label}
      className="hover:text-[#171918] disabled:opacity-40"
    >
      {children}
    </button>
  )
}

function allocationOf(rule: Rule, baseline: number): number {
  if (rule.method === 'fixed') return rule.value
  if (baseline <= 0) return 0
  return Math.floor((baseline * rule.value) / 10000)
}

function RuleModal({
  open,
  rule,
  wallets,
  beneficiaries,
  baseline,
  initialDestination,
  onClose,
}: {
  open: boolean
  rule: Rule | null
  wallets: Wallet[]
  beneficiaries: Beneficiary[]
  baseline: number
  initialDestination: RuleDestination | null
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(rule?.name ?? '')
  const [priority, setPriority] = useState(String(rule?.priority ?? 10))
  const [destinationType, setDestinationType] = useState<'wallet' | 'beneficiary'>(
    rule?.destination_type ?? initialDestination?.type ?? (wallets.length ? 'wallet' : 'beneficiary'),
  )
  const [destinationId, setDestinationId] = useState(
    rule?.wallet_id ?? rule?.beneficiary_id ?? initialDestination?.id ?? wallets[0]?.id ?? beneficiaries[0]?.id ?? '',
  )
  const [method, setMethod] = useState<'percentage' | 'fixed'>(rule?.method ?? 'percentage')
  const [value, setValue] = useState(
    rule ? (rule.method === 'percentage' ? String(rule.value / 100) : koboToPlain(rule.value)) : '',
  )
  const [activate, setActivate] = useState(rule ? rule.status === 'active' : true)
  const [error, setError] = useState('')
  const [lastKey, setLastKey] = useState('')

  const key = `${open}-${rule?.id ?? 'new'}-${initialDestination?.type ?? ''}-${initialDestination?.id ?? ''}`
  if (key !== lastKey) {
    setLastKey(key)
    setName(rule?.name ?? '')
    setPriority(String(rule?.priority ?? 10))
    setDestinationType(rule?.destination_type ?? initialDestination?.type ?? (wallets.length ? 'wallet' : 'beneficiary'))
    setDestinationId(rule?.wallet_id ?? rule?.beneficiary_id ?? initialDestination?.id ?? wallets[0]?.id ?? beneficiaries[0]?.id ?? '')
    setMethod(rule?.method ?? 'percentage')
    setValue(rule ? (rule.method === 'percentage' ? String(rule.value / 100) : koboToPlain(rule.value)) : '')
    setActivate(rule ? rule.status === 'active' : true)
    setError('')
  }

  const options = destinationType === 'wallet' ? wallets : beneficiaries

  const mutation = useMutation({
    mutationFn: async () => {
      if (!name.trim()) throw new Error('Enter a rule name.')
      let ruleValue: number
      if (method === 'percentage') {
        const percent = Number(value)
        if (!Number.isFinite(percent) || percent <= 0 || percent > 100) throw new Error('Enter a percentage between 1 and 100.')
        ruleValue = Math.round(percent * 100)
      } else {
        const parsed = parseNairaToKobo(value)
        if (!parsed || parsed <= 0) throw new Error('Enter an amount greater than zero.')
        ruleValue = parsed
      }
      const priorityValue = Number(priority) || 1
      if (priorityValue < 1 || priorityValue > 10) throw new Error('Priority must be between 1 and 10.')

      if (rule) {
        const updated = await updateRule(rule.id, { name: name.trim(), method, value: ruleValue, priority: priorityValue })
        if (activate && updated.rule.status !== 'active') await activateRule(rule.id)
        if (!activate && updated.rule.status === 'active') await pauseRule(rule.id)
        return updated
      }

      const created = await createRule({
        name: name.trim(),
        destination_type: destinationType,
        wallet_id: destinationType === 'wallet' ? destinationId : null,
        beneficiary_id: destinationType === 'beneficiary' ? destinationId : null,
        method,
        value: ruleValue,
        priority: priorityValue,
      })
      if (activate) await activateRule(created.rule.id)
      return created
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rules'] })
      onClose()
    },
    onError: (err) =>
      setError(err instanceof ApiError ? (Object.values(err.fields ?? {})[0] ?? err.message) : (err as Error).message),
  })

  return (
    <DestinationDialog
      open={open}
      onClose={onClose}
      title={rule ? 'Edit Split Rule' : 'Create Split Rule'}
      description="Configure automatic distribution of incoming funds according to your preferences."
      className="max-w-[454px] rounded-[14px]"
      footerClassName="!flex-col !gap-0 !px-4 !py-4"
      footer={
        <DialogButton
          loading={mutation.isPending}
          disabled={!rule && options.length === 0}
          onClick={() => {
            setError('')
            mutation.mutate()
          }}
          className="h-[40px] w-full flex-none rounded-[9px] text-[12px]"
        >
          {rule ? 'Save changes' : activate ? 'Activate Split Rule' : 'Save as draft'}
        </DialogButton>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <DestinationField
            label="Rule Name *"
            placeholder="e.g Payment for gbese"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="!mt-1 !h-[40px] !rounded-[9px] !px-3 !text-[12px]"
          />
          <label className="block">
            <span className="text-[12px] font-medium text-[#344054]">Priority</span>
            <select
              aria-label="Priority"
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
              className="mt-1 h-[40px] w-full rounded-[9px] border border-[#D0D5DD] bg-white px-3 text-[12px] text-[#171918] outline-none focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15"
            >
              {Array.from({ length: 10 }, (_, index) => String(index + 1)).map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
        </div>

        <div>
          <p className="mb-2 text-[12px] font-medium text-[#344054]">Destination Type *</p>
          <div role="group" aria-label="Destination Type" className="grid grid-cols-2 gap-2">
            {([
              { type: 'wallet' as const, label: 'Move to Wallet', description: 'Internal budget, savings account', icon: WalletIcon },
              { type: 'beneficiary' as const, label: 'Send to Beneficiary', description: 'External bank payout', icon: UsersRound },
            ]).map(({ type, label, description, icon: Icon }) => {
              const selected = destinationType === type
              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={selected}
                  disabled={Boolean(rule)}
                  onClick={() => {
                    setDestinationType(type)
                    setDestinationId((type === 'wallet' ? wallets : beneficiaries)[0]?.id ?? '')
                  }}
                  className={cn(
                    'flex min-h-[44px] min-w-0 items-center gap-2 rounded-[10px] border px-2.5 py-1.5 text-left disabled:cursor-not-allowed',
                    selected ? 'border-[#171918] bg-white' : 'border-[#EAECF0] bg-white hover:border-[#D0D5DD]',
                  )}
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#F0F0F0] text-[#555653]">
                    <Icon className="size-3.5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[10px] font-medium text-[#171918]">{label}</span>
                    <span className="block truncate text-[9px] text-[#8A8A8A]">{description}</span>
                  </span>
                  <span className={cn('grid size-4 shrink-0 place-items-center rounded-full border', selected ? 'border-[#171918]' : 'border-[#D0D5DD')}>
                    {selected && <span className="size-2 rounded-full bg-[#171918]" />}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <DestinationSelect
            label={destinationType === 'wallet' ? 'Select Wallet *' : 'Select Beneficiary *'}
            value={destinationId}
            disabled={Boolean(rule)}
            onChange={(event) => setDestinationId(event.target.value)}
            className="!mt-1 !h-[40px] !rounded-[9px] !px-3 !text-[12px]"
          >
            {!destinationId && <option value="">Select a destination</option>}
            {options.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}{'name' in item && 'balance' in item ? ` (current bal: ${formatNairaWhole(item.balance)})` : ''}
              </option>
            ))}
          </DestinationSelect>
        </div>

        {options.length === 0 && (
          <p className="rounded-lg bg-[#FFF6DB] px-3 py-2 text-[11px] text-[#8A5A00]">
            Add a {destinationType} on the Destinations page first.{' '}
            <Link to={destinationType === 'wallet' ? '/wallets' : '/beneficiaries'} className="font-semibold underline">
              Go to Destinations
            </Link>
          </p>
        )}

        <div>
          <p className="mb-2 text-[12px] font-medium text-[#344054]">Allocation Method &amp; Value *</p>
          <div className="mb-2 inline-flex rounded-[9px] bg-[#F4F4F3] p-1">
            <button
              type="button"
              aria-pressed={method === 'fixed'}
              onClick={() => setMethod('fixed')}
              className={cn('h-6 rounded-[7px] px-3 text-[10px]', method === 'fixed' ? 'bg-white font-medium text-[#171918] shadow-sm' : 'text-[#8A8A8A]')}
            >
              Fix Amount (₦)
            </button>
            <button
              type="button"
              aria-pressed={method === 'percentage'}
              onClick={() => setMethod('percentage')}
              className={cn('h-6 rounded-[7px] px-3 text-[10px]', method === 'percentage' ? 'bg-white font-medium text-[#171918] shadow-sm' : 'text-[#8A8A8A]')}
            >
              Percentage (%)
            </button>
          </div>
          <DestinationField
            label={method === 'percentage' ? 'Percentage of Salary' : 'Amount (₦)'}
            placeholder={method === 'percentage' ? 'e.g 20%' : 'e.g ₦30,000'}
            inputMode="decimal"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="!mt-0 !h-[40px] !rounded-[9px] !px-3 !text-[12px]"
          />
          {baseline > 0 && value && (
            <p className="mt-1 text-[10px] text-[#6F7472]">
              About {formatNairaWhole(method === 'percentage'
                ? Math.floor((baseline * Number(value)) / 100)
                : parseNairaToKobo(value) ?? 0)} per salary
            </p>
          )}
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-[#FFEDE8] px-3 py-2 text-[11px] text-[#C94830]">
            {error}
          </p>
        )}
      </div>
    </DestinationDialog>
  )
}

function DeleteRuleDialog({
  rule,
  onClose,
  onDeleted,
}: {
  rule: Rule
  onClose: () => void
  onDeleted: () => void
}) {
  const mutation = useMutation({
    mutationFn: () => deleteRule(rule.id),
    onSuccess: onDeleted,
  })
  return (
    <DestinationDialog
      open
      onClose={onClose}
      title="Delete split rule?"
      footer={
        <>
          <DialogButton variant="secondary" onClick={onClose}>
            Cancel
          </DialogButton>
          <DialogButton
            loading={mutation.isPending}
            onClick={() => mutation.mutate()}
            className="border-[#E65D48] bg-[#E65D48] hover:bg-[#B42318]"
          >
            Delete
          </DialogButton>
        </>
      }
    >
      <p className="text-[14px] leading-relaxed text-[#555653]">
        <strong className="text-[#171918]">{rule.name}</strong> will stop funding {rule.destination_name}. Past runs keep
        their history.
      </p>
      {mutation.error && (
        <p role="alert" className="mt-4 rounded-lg bg-[#FFEDE8] px-3 py-2 text-[12px] text-[#C94830]">
          {mutation.error instanceof ApiError ? mutation.error.message : 'Could not delete the rule.'}
        </p>
      )}
    </DestinationDialog>
  )
}
