import { useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  CirclePause,
  CirclePlay,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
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
  formatDate,
  PillTabs,
} from '@/features/destinations/ui'

const ruleColors = ['#33A7F5', '#33F5F1', '#171918', '#0C466D', '#8A38F5', '#FC4F24', '#0F9523', '#E7B54A']

export function RulesPage() {
  const queryClient = useQueryClient()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Rule | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Rule | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'active' | 'paused' | 'draft'>('all')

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
            <Link
              to="/splits"
              className="flex h-10 items-center gap-1.5 rounded-[10px] border border-[#D0D5DD] bg-white px-4 text-[14px] font-medium text-[#344054] transition-colors hover:bg-[#F9FAFB]"
            >
              Run history
            </Link>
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
          <div className="rounded-[20px] border border-[#E4E4E4] bg-[#FBFDFF] p-5">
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
              <div className="mt-2 flex h-[26px] w-full overflow-hidden rounded-[8px] bg-[#ECECEC]">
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
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search rules"
                    aria-label="Search rules"
                    className="min-w-0 flex-1 bg-transparent text-[13px] text-[#171918] outline-none placeholder:text-[#A0A5A3]"
                  />
                </label>
                <PillTabs
                  value={filter}
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'active', label: 'Active' },
                    { value: 'paused', label: 'Paused' },
                    { value: 'draft', label: 'Draft' },
                  ]}
                  onChange={setFilter}
                />
              </div>
            </div>

            <div className="mt-4 overflow-x-auto rounded-[16px] bg-white">
              <div className="min-w-[1000px]">
                <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_110px_100px_120px_130px_120px_120px] items-center gap-3 border-b border-[#E4E4E4] bg-[#F9F9F9] px-4 py-3 text-[12px] text-[#555653]">
                  <span>Rule Name</span>
                  <span>Destination</span>
                  <span>Condition</span>
                  <span>Method</span>
                  <span>Priority</span>
                  <span>Date Created</span>
                  <span>Allocated</span>
                  <span className="text-right">Action</span>
                </div>

                {rows.map((rule) => (
                  <div
                    key={rule.id}
                    className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_110px_100px_120px_130px_120px_120px] items-center gap-3 border-b border-[#EFEFEF] px-4 py-4 text-[13px] last:border-0"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className={cn(
                          'size-2.5 shrink-0 rounded-full',
                          rule.status === 'active' ? 'bg-[#0F9523]' : rule.status === 'paused' ? 'bg-[#E7B54A]' : 'bg-[#A0A5A3]',
                        )}
                      />
                      <span className="truncate font-medium text-[#171918]">{rule.name}</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[#171918]">{rule.destination_name}</span>
                      <span className="block text-[11px] capitalize text-[#6F7472]">{rule.destination_type}</span>
                    </span>
                    <span className="text-[#171918]">Every inflow</span>
                    <span className="text-[#171918]">
                      {rule.method === 'percentage' ? `${rule.value / 100}%` : formatNairaWhole(rule.value)}
                    </span>
                    <span className="text-[#171918]">{rule.priority}</span>
                    <span className="whitespace-nowrap text-[#171918]">{formatDate(rule.created_at)}</span>
                    <span className="font-medium text-[#171918]">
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

            <p className="mt-4 text-[12px] text-[#6F7472]">
              Showing {rows.length} of {rules.length} rules
            </p>
          </div>
        </section>
      </div>

      <RuleModal
        open={modalOpen}
        rule={editing}
        wallets={wallets}
        beneficiaries={beneficiaries}
        baseline={baseline}
        onClose={() => {
          setModalOpen(false)
          setEditing(null)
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
  onClose,
}: {
  open: boolean
  rule: Rule | null
  wallets: Wallet[]
  beneficiaries: Beneficiary[]
  baseline: number
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(rule?.name ?? '')
  const [priority, setPriority] = useState(String(rule?.priority ?? 1))
  const [destinationType, setDestinationType] = useState<'wallet' | 'beneficiary'>(
    rule?.destination_type ?? (wallets.length ? 'wallet' : 'beneficiary'),
  )
  const [destinationId, setDestinationId] = useState(
    rule?.wallet_id ?? rule?.beneficiary_id ?? wallets[0]?.id ?? beneficiaries[0]?.id ?? '',
  )
  const [method, setMethod] = useState<'percentage' | 'fixed'>(rule?.method ?? 'percentage')
  const [value, setValue] = useState(
    rule ? (rule.method === 'percentage' ? String(rule.value / 100) : koboToPlain(rule.value)) : '',
  )
  const [activate, setActivate] = useState(rule ? rule.status === 'active' : true)
  const [error, setError] = useState('')
  const [lastKey, setLastKey] = useState('')

  const key = `${open}-${rule?.id ?? 'new'}`
  if (key !== lastKey) {
    setLastKey(key)
    setName(rule?.name ?? '')
    setPriority(String(rule?.priority ?? 1))
    setDestinationType(rule?.destination_type ?? (wallets.length ? 'wallet' : 'beneficiary'))
    setDestinationId(rule?.wallet_id ?? rule?.beneficiary_id ?? wallets[0]?.id ?? beneficiaries[0]?.id ?? '')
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
      footer={
        <>
          <DialogButton variant="secondary" onClick={onClose}>
            Cancel
          </DialogButton>
          <DialogButton
            loading={mutation.isPending}
            disabled={!rule && options.length === 0}
            onClick={() => {
              setError('')
              mutation.mutate()
            }}
          >
            {rule ? 'Save changes' : activate ? 'Create & activate' : 'Save as draft'}
          </DialogButton>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <DestinationField
            label="Rule Name *"
            placeholder="e.g Emergency savings"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <DestinationField
            label="Priority"
            placeholder="1"
            inputMode="numeric"
            maxLength={2}
            value={priority}
            onChange={(event) => setPriority(event.target.value.replace(/\D/g, '').slice(0, 2))}
            hint="1 runs first, up to 10."
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <DestinationSelect
            label="Destination Type *"
            value={destinationType}
            disabled={Boolean(rule)}
            onChange={(event) => {
              const next = event.target.value as 'wallet' | 'beneficiary'
              setDestinationType(next)
              setDestinationId((next === 'wallet' ? wallets : beneficiaries)[0]?.id ?? '')
            }}
          >
            <option value="wallet">Wallet</option>
            <option value="beneficiary">Beneficiary</option>
          </DestinationSelect>
          <DestinationSelect
            label={destinationType === 'wallet' ? 'Select Wallet *' : 'Select Beneficiary *'}
            value={destinationId}
            disabled={Boolean(rule)}
            onChange={(event) => setDestinationId(event.target.value)}
          >
            {options.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </DestinationSelect>
        </div>

        {options.length === 0 && (
          <p className="rounded-lg bg-[#FFF6DB] px-3 py-2 text-[12px] text-[#8A5A00]">
            Add a {destinationType} on the Destinations page first.{' '}
            <Link to={destinationType === 'wallet' ? '/wallets' : '/beneficiaries'} className="font-semibold underline">
              Go to Destinations
            </Link>
          </p>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <DestinationSelect
            label="Allocation Method *"
            value={method}
            onChange={(event) => setMethod(event.target.value as 'percentage' | 'fixed')}
          >
            <option value="percentage">Percentage</option>
            <option value="fixed">Fix Amount</option>
          </DestinationSelect>
          <DestinationField
            label={method === 'percentage' ? 'Percentage of Salary' : 'Amount (₦)'}
            placeholder={method === 'percentage' ? 'e.g 20' : 'e.g 50,000'}
            inputMode="decimal"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            hint={
              baseline > 0 && value
                ? `About ${formatNairaWhole(
                    method === 'percentage' ? Math.floor((baseline * Number(value)) / 100) : parseNairaToKobo(value) ?? 0,
                  )} per salary`
                : undefined
            }
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <DestinationSelect label="Qualifying Inflow" value="every" disabled onChange={() => undefined}>
            <option value="every">Every eligible inflow</option>
          </DestinationSelect>
          <DestinationSelect label="Execution Mode" value="instant" disabled onChange={() => undefined}>
            <option value="instant">As money comes in</option>
          </DestinationSelect>
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-[#344054]">
          <input
            type="checkbox"
            checked={activate}
            onChange={(event) => setActivate(event.target.checked)}
            className="size-4 rounded border-[#D0D5DD] accent-[#33A7F5]"
          />
          Activate this rule immediately
        </label>

        {error && (
          <p role="alert" className="rounded-lg bg-[#FFEDE8] px-3 py-2 text-[12px] text-[#C94830]">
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
