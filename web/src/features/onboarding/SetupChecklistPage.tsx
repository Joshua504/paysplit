import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  Banknote,
  Check,
  ChevronLeft,
  ChevronRight,
  Landmark,
  LoaderCircle,
  PiggyBank,
  SlidersHorizontal,
  Users,
} from 'lucide-react'
import { TopNav } from '@/features/dashboard/TopNav'
import { useMe } from '@/features/auth/useSession'
import { ApiError } from '@/lib/api'
import { koboToPlain, parseNairaToKobo } from '@/lib/money'
import { cn } from '@/lib/cn'
import {
  activateRule,
  createBeneficiary,
  createRule,
  createWallet,
  getIncomeProfile,
  getSalaryAccount,
  listBanks,
  listBeneficiaries,
  listRules,
  listWallets,
  lookupAccount,
  provisionSalaryAccount,
  saveIncomeProfile,
  updateSalaryDay,
  type Accent,
} from '@/features/destinations/api'
import { DestinationField, DestinationSelect } from '@/features/destinations/ui'

const steps = [
  { key: 'income', label: 'Salary Income Source', icon: Banknote },
  { key: 'account', label: 'Payment Method', icon: Landmark },
  { key: 'wallet', label: 'First Wallet', icon: PiggyBank },
  { key: 'beneficiary', label: 'First Beneficiary', icon: Users },
  { key: 'rule', label: 'First Split Rule', icon: SlidersHorizontal },
] as const

type StepIndex = number

export function SetupChecklistPage() {
  const queryClient = useQueryClient()
  const { data: user } = useMe()
  const [step, setStep] = useState<StepIndex>(0)
  const [notice, setNotice] = useState('')

  const incomeQuery = useQuery({ queryKey: ['income-profile'], queryFn: getIncomeProfile })
  const salaryQuery = useQuery({ queryKey: ['salary-account'], queryFn: getSalaryAccount })
  const walletsQuery = useQuery({
    queryKey: ['wallets'],
    queryFn: async () => (await listWallets()).wallets,
  })
  const beneficiariesQuery = useQuery({
    queryKey: ['beneficiaries'],
    queryFn: async () => (await listBeneficiaries()).beneficiaries,
  })
  const rulesQuery = useQuery({
    queryKey: ['rules'],
    queryFn: async () => (await listRules()).rules,
  })

  const wallets = walletsQuery.data ?? []
  const beneficiaries = beneficiariesQuery.data ?? []
  const existingRules = rulesQuery.data ?? []
  const usedWalletIds = new Set(existingRules.map((rule) => rule.wallet_id).filter((id): id is string => Boolean(id)))
  const usedBeneficiaryIds = new Set(
    existingRules.map((rule) => rule.beneficiary_id).filter((id): id is string => Boolean(id)),
  )
  const salaryAccount = salaryQuery.data?.salary_account ?? null
  const income = incomeQuery.data?.income_profile ?? null

  const completed = [Boolean(income), Boolean(salaryAccount), wallets.length > 0, beneficiaries.length > 0, false]
  const doneCount = completed.slice(0, 4).filter(Boolean).length

  const goTo = (index: StepIndex) => {
    setNotice('')
    setStep(Math.max(0, Math.min(steps.length - 1, index)))
  }

  return (
    <div className="min-h-dvh bg-[#0B0C0C]">
      <TopNav mode="kyc" active="Dashboard" />

      <div className="relative min-h-[calc(100dvh-66px)] overflow-hidden">
        {/* Blurred dashboard backdrop */}
        <div aria-hidden="true" className="pointer-events-none select-none blur-[2px]">
          <div className="h-[342px] bg-gradient-to-b from-[#000000] to-[#121212] px-9 pt-[96px]">
            <p className="font-display text-[38px] leading-tight text-white">
              Good Afternoon, {user?.first_name ?? 'there'}!
            </p>
            <p className="mt-2 text-[16px] text-[#C1C1C1]">
              {new Date().toLocaleDateString('en-NG', { weekday: 'long', month: 'long', day: 'numeric' })}
            </p>
            <div className="mt-10 grid grid-cols-3 gap-6 opacity-50">
              {[0, 1, 2].map((index) => (
                <div key={index} className="h-[120px] rounded-[20px] bg-black/60" />
              ))}
            </div>
          </div>
          <div className="mx-5 mt-5 grid gap-5">
            <div className="h-[220px] rounded-[32px] bg-white" />
            <div className="h-[180px] rounded-[32px] bg-white" />
          </div>
        </div>

        <div className="absolute inset-0 bg-black/55" />

        <div className="absolute inset-0 flex items-start justify-center overflow-y-auto px-4 py-10 sm:py-16">
          <div className="w-full max-w-[678px] overflow-hidden rounded-[20px] bg-white shadow-[0_40px_120px_-20px_rgba(0,0,0,0.6)]">
            <div className="relative border-b border-[#EAECF0] px-6 py-6">
              <h1 className="text-[18px] font-medium text-[#101828]">Configure your Salary Partitions</h1>
              <p className="mt-1 text-[14px] text-[#475467]">
                Complete these {steps.length} rapid steps to activate automated payroll distribution.
              </p>
              <div className="mt-4 flex items-center gap-2">
                {steps.map((item, index) => {
                  const Icon = item.icon
                  const isDone = completed[index]
                  const isActive = index === step
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => goTo(index)}
                      aria-label={item.label}
                      className={cn(
                        'grid size-8 place-items-center rounded-full border transition-colors',
                        isDone
                          ? 'border-[#0F9523] bg-[#EAFFED] text-[#0F9523]'
                          : isActive
                            ? 'border-[#33A7F5] bg-[#EAF6FF] text-[#33A7F5]'
                            : 'border-[#E4E4E4] bg-white text-[#A0A5A3]',
                      )}
                    >
                      {isDone ? <Check className="size-4" strokeWidth={3} aria-hidden="true" /> : <Icon className="size-4" aria-hidden="true" />}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="px-6 py-6">
              <p className="text-2xs font-semibold uppercase tracking-[0.14em] text-[#33A7F5]">
                Step {step + 1} of {steps.length}
              </p>
              <h2 className="mt-1 text-[20px] font-semibold text-[#101828]">{steps[step].label}</h2>

              <div className="mt-6">
                {step === 0 && (
                  <IncomeStep
                    initial={income}
                    onSaved={() => {
                      queryClient.invalidateQueries({ queryKey: ['income-profile'] })
                      setNotice('Income source saved.')
                      goTo(1)
                    }}
                  />
                )}
                {step === 1 && (
                  <AccountStep
                    payday={income?.payday ?? null}
                    account={salaryAccount}
                    onSaved={() => {
                      queryClient.invalidateQueries({ queryKey: ['salary-account'] })
                      setNotice('Salary account activated.')
                      goTo(2)
                    }}
                  />
                )}
                {step === 2 && (
                  <WalletStep
                    onSaved={() => {
                      queryClient.invalidateQueries({ queryKey: ['wallets'] })
                      setNotice('Wallet created.')
                      goTo(3)
                    }}
                  />
                )}
                {step === 3 && (
                  <BeneficiaryStep
                    onSaved={() => {
                      queryClient.invalidateQueries({ queryKey: ['beneficiaries'] })
                      setNotice('Beneficiary added.')
                      goTo(4)
                    }}
                  />
                )}
                {step === 4 && (
                  <RuleStep
                    wallets={wallets}
                    beneficiaries={beneficiaries}
                    usedWalletIds={usedWalletIds}
                    usedBeneficiaryIds={usedBeneficiaryIds}
                    onSaved={() => {
                      queryClient.invalidateQueries({ queryKey: ['rules'] })
                      setNotice('Split rule activated.')
                    }}
                  />
                )}
              </div>

              {notice && (
                <p className="mt-5 flex items-center gap-1.5 rounded-lg bg-[#EAFFED] px-3 py-2 text-[12px] text-[#0F7A22]">
                  <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
                  {notice}
                </p>
              )}

              <div className="mt-6 flex items-center justify-between border-t border-[#EAECF0] pt-5">
                <button
                  type="button"
                  onClick={() => (step === 0 ? undefined : goTo(step - 1))}
                  disabled={step === 0}
                  className="flex h-[44px] items-center gap-1.5 rounded-[10px] border border-[#D0D5DD] px-4 text-[14px] font-medium text-[#344054] transition-colors hover:bg-[#F9FAFB] disabled:opacity-40"
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  Back
                </button>
                <div className="flex items-center gap-1.5">
                  {steps.map((item, index) => (
                    <span
                      key={item.key}
                      className={cn(
                        'size-[7px] rounded-full',
                        index === step ? 'bg-[#F16A26]' : 'bg-[#F2F4F7]',
                      )}
                      aria-hidden="true"
                    />
                  ))}
                </div>
                <Link
                  to="/dashboard"
                  className={cn(
                    'flex h-[44px] items-center gap-1.5 rounded-[10px] px-4 text-[14px] font-medium transition-colors',
                    step === steps.length - 1
                      ? 'bg-[#33A7F5] text-white hover:bg-[#1E9AE8]'
                      : 'border border-[#D0D5DD] text-[#344054] hover:bg-[#F9FAFB]',
                  )}
                >
                  {step === steps.length - 1 ? 'Complete setup' : 'Skip to dashboard'}
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Link>
              </div>

              <p className="mt-4 text-center text-[12px] text-[#6F7472]">
                {doneCount} of 4 required steps complete · you can finish these in settings later
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function StepError({ error }: { error: unknown }) {
  if (!error) return null
  const message =
    error instanceof ApiError
      ? (Object.values(error.fields ?? {})[0] ?? (error.message || 'Something went wrong. Try again.'))
      : (error as Error).message
  if (!message) return null
  return (
    <p role="alert" className="mt-4 rounded-lg bg-[#FFEDE8] px-3 py-2 text-[12px] text-[#C94830]">
      {message}
    </p>
  )
}

function IncomeStep({
  initial,
  onSaved,
}: {
  initial: { income_source: 'salary' | 'business'; employer_name: string | null; business_type: string | null; business_category: string | null; monthly_amount: number; payday: number | null } | null
  onSaved: () => void
}) {
  const [source, setSource] = useState<'salary' | 'business'>(initial?.income_source ?? 'salary')
  const [employer, setEmployer] = useState(initial?.employer_name ?? '')
  const [businessType, setBusinessType] = useState(initial?.business_type ?? '')
  const [businessCategory, setBusinessCategory] = useState(initial?.business_category ?? '')
  const [amount, setAmount] = useState(initial?.monthly_amount ? koboToPlain(initial.monthly_amount) : '')
  const [payday, setPayday] = useState(initial?.payday ? String(initial.payday) : '')
  const [error, setError] = useState('')

  const mutation = useMutation({
    mutationFn: () => {
      const monthly = parseNairaToKobo(amount)
      if (!monthly || monthly <= 0) throw new Error('Enter your monthly amount.')
      const day = payday ? Number(payday) : null
      if (day !== null && (day < 1 || day > 31)) throw new Error('Payday must be between 1 and 31.')
      return saveIncomeProfile({
        income_source: source,
        employer_name: source === 'salary' ? employer : null,
        business_type: source === 'business' ? businessType : null,
        business_category: source === 'business' ? businessCategory : null,
        monthly_amount: monthly,
        payday: day,
      })
    },
    onSuccess: onSaved,
    onError: (err) => setError(err instanceof ApiError ? (Object.values(err.fields ?? {})[0] ?? err.message) : (err as Error).message),
  })

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        {(['salary', 'business'] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setSource(value)}
            className={cn(
              'flex h-[80px] flex-col items-start justify-center gap-1 rounded-[12px] border px-4 text-left transition-colors',
              source === value ? 'border-[#33A7F5] bg-[#EAF6FF]' : 'border-[#D0D5DD] bg-white hover:bg-[#F9FAFB]',
            )}
          >
            <span className="text-[14px] font-semibold capitalize text-[#101828]">{value}</span>
            <span className="text-[12px] text-[#475467]">
              {value === 'salary' ? 'Employed and paid monthly' : 'Self-employed or business owner'}
            </span>
          </button>
        ))}
      </div>

      {source === 'salary' ? (
        <DestinationField
          label="Employer *"
          placeholder="e.g Talent Nation"
          value={employer}
          onChange={(event) => setEmployer(event.target.value)}
          hint="The company or organisation that pays your salary."
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          <DestinationField
            label="Business Type *"
            placeholder="e.g Private Limited Company"
            value={businessType}
            onChange={(event) => setBusinessType(event.target.value)}
          />
          <DestinationField
            label="Business Category *"
            placeholder="e.g Supermarket & FMCG Retail"
            value={businessCategory}
            onChange={(event) => setBusinessCategory(event.target.value)}
          />
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <DestinationField
          label="Monthly Salary Amount (₦)"
          placeholder="e.g 850,000"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          hint="Used to preview your split before each payday."
        />
        <DestinationField
          label="Payday Day of Month"
          placeholder="e.g 25"
          inputMode="numeric"
          maxLength={2}
          value={payday}
          onChange={(event) => setPayday(event.target.value.replace(/\D/g, '').slice(0, 2))}
          hint="The day your salary usually lands."
        />
      </div>

      <StepError error={error || mutation.error} />
      <button
        type="button"
        onClick={() => {
          setError('')
          mutation.mutate()
        }}
        disabled={mutation.isPending}
        className="flex h-[52px] w-full items-center justify-center rounded-[10px] bg-[#33A7F5] text-[15px] font-medium text-white hover:bg-[#1E9AE8] disabled:opacity-60"
      >
        {mutation.isPending ? 'Saving…' : 'Continue'}
      </button>
    </div>
  )
}

function AccountStep({
  account,
  payday,
  onSaved,
}: {
  account: { account_number: string; bank_name: string; account_name: string; status: string } | null
  payday: number | null
  onSaved: () => void
}) {
  const [bvn, setBvn] = useState('')
  const [error, setError] = useState('')
  const mutation = useMutation({
    mutationFn: async () => {
      if (account) {
        if (payday) await updateSalaryDay(payday)
        return
      }
      if (bvn && !/^\d{11}$/.test(bvn)) throw new Error('Enter your 11-digit BVN.')
      return provisionSalaryAccount(bvn ? { bvn } : {})
    },
    onSuccess: onSaved,
    onError: (err) => setError(err instanceof ApiError ? (Object.values(err.fields ?? {})[0] ?? err.message) : (err as Error).message),
  })

  if (account) {
    return (
      <div className="space-y-5">
        <div className="rounded-[14px] border border-[#0F9523]/30 bg-[#F6FFF8] p-5">
          <p className="flex items-center gap-2 text-[14px] font-semibold text-[#0F7A22]">
            <Check className="size-4" strokeWidth={3} aria-hidden="true" />
            Salary account active
          </p>
          <p className="mt-3 text-[22px] font-semibold tracking-[0.02em] text-[#101828]">{account.account_number}</p>
          <p className="mt-1 text-[13px] text-[#475467]">
            {account.bank_name} · {account.account_name}
          </p>
        </div>
        <p className="text-[13px] leading-relaxed text-[#475467]">
          Share this reserved account with your employer. Your salary lands here and PaySplit splits it automatically.
        </p>
        <StepError error={error || mutation.error} />
        <button
          type="button"
          onClick={() => mutation.mutate()}
          disabled={mutation.isPending}
          className="flex h-[52px] w-full items-center justify-center rounded-[10px] bg-[#33A7F5] text-[15px] font-medium text-white hover:bg-[#1E9AE8] disabled:opacity-60"
        >
          {mutation.isPending ? 'Saving…' : 'Continue'}
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-[14px] border-2 border-[#33A7F5] bg-[#F5FBFF] p-5">
          <p className="flex items-center gap-2 text-[14px] font-semibold text-[#101828]">
            <Landmark className="size-4 text-[#33A7F5]" aria-hidden="true" />
            Direct deposit
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-[#475467]">Wema Bank · powered by Monnify</p>
          <p className="mt-1 text-[11px] font-medium text-[#0F9523]">Dedicated account reserved for you</p>
        </div>
        <div className="rounded-[14px] border border-[#EAEAEA] bg-[#FAFAFA] p-5 opacity-70">
          <p className="flex items-center gap-2 text-[14px] font-semibold text-[#667085]">
            <Landmark className="size-4" aria-hidden="true" />
            Salary transfer
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-[#667085]">Providus Bank · PaySplit</p>
          <p className="mt-1 text-[11px] font-medium text-[#A0A5A3]">Coming soon</p>
        </div>
      </div>
      <DestinationField
        label="BVN"
        placeholder="e.g 22222222222"
        inputMode="numeric"
        maxLength={11}
        value={bvn}
        onChange={(event) => setBvn(event.target.value.replace(/\D/g, '').slice(0, 11))}
        hint="Used once with the provider to reserve your salary account."
      />
      <StepError error={error || mutation.error} />
      <button
        type="button"
        onClick={() => {
          setError('')
          mutation.mutate()
        }}
        disabled={mutation.isPending}
        className="flex h-[52px] w-full items-center justify-center rounded-[10px] bg-[#33A7F5] text-[15px] font-medium text-white hover:bg-[#1E9AE8] disabled:opacity-60"
      >
        {mutation.isPending ? 'Activating…' : 'Reserve my salary account'}
      </button>
    </div>
  )
}

const accents: { value: Accent; label: string; color: string }[] = [
  { value: 'green', label: 'Green', color: '#0F9523' },
  { value: 'orange', label: 'Orange', color: '#FC4F24' },
  { value: 'purple', label: 'Purple', color: '#8A38F5' },
  { value: 'blue', label: 'Blue', color: '#33A7F5' },
  { value: 'gold', label: 'Gold', color: '#E7B54A' },
  { value: 'red', label: 'Red', color: '#E65D48' },
]

function WalletStep({ onSaved }: { onSaved: () => void }) {
  const [name, setName] = useState('')
  const [category, setCategory] = useState('savings')
  const [target, setTarget] = useState('')
  const [noTarget, setNoTarget] = useState(false)
  const [accent, setAccent] = useState<Accent>('green')
  const [error, setError] = useState('')
  const mutation = useMutation({
    mutationFn: () => {
      const targetKobo = noTarget ? null : parseNairaToKobo(target)
      if (!noTarget && (!targetKobo || targetKobo <= 0)) throw new Error('Enter a target or tick “No targeted amount”.')
      return createWallet({ name: name.trim(), category, target_amount: targetKobo, accent_color: accent })
    },
    onSuccess: onSaved,
    onError: (err) => setError(err instanceof ApiError ? (Object.values(err.fields ?? {})[0] ?? err.message) : (err as Error).message),
  })
  return (
    <div className="space-y-5">
      <DestinationField label="Wallet Name *" placeholder="e.g Dec Trip Fund" value={name} onChange={(event) => setName(event.target.value)} />
      <div className="grid gap-5 sm:grid-cols-2">
        <DestinationSelect label="Select Category" value={category} onChange={(event) => setCategory(event.target.value)}>
          {[
            ['savings', 'Savings'],
            ['emergency', 'Emergency'],
            ['rent', 'Rent'],
            ['bills', 'Bills'],
            ['education', 'Education'],
            ['travel', 'Travel'],
            ['investment', 'Investment'],
            ['other', 'Other'],
          ].map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </DestinationSelect>
        <div>
          <DestinationField
            label="Budget Target Amount (₦)"
            placeholder="e.g 1,500,000"
            inputMode="decimal"
            value={noTarget ? '' : target}
            disabled={noTarget}
            onChange={(event) => setTarget(event.target.value)}
          />
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-[13px] text-[#344054]">
            <input type="checkbox" checked={noTarget} onChange={(event) => setNoTarget(event.target.checked)} className="size-4 accent-[#33A7F5]" />
            No targeted amount
          </label>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {accents.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setAccent(item.value)}
            aria-label={item.label}
            aria-pressed={accent === item.value}
            className={cn(
              'grid size-9 place-items-center rounded-full border-2 text-white',
              accent === item.value ? 'border-[#171918]' : 'border-transparent',
            )}
            style={{ backgroundColor: item.color }}
          >
            {accent === item.value && <Check className="size-4" strokeWidth={3} aria-hidden="true" />}
          </button>
        ))}
      </div>
      <StepError error={error || mutation.error} />
      <button
        type="button"
        onClick={() => {
          if (!name.trim()) return setError('Enter a wallet name.')
          setError('')
          mutation.mutate()
        }}
        disabled={mutation.isPending}
        className="flex h-[52px] w-full items-center justify-center rounded-[10px] bg-[#33A7F5] text-[15px] font-medium text-white hover:bg-[#1E9AE8] disabled:opacity-60"
      >
        {mutation.isPending ? 'Creating…' : 'Create wallet'}
      </button>
    </div>
  )
}

function BeneficiaryStep({ onSaved }: { onSaved: () => void }) {
  const [bankCode, setBankCode] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [accountName, setAccountName] = useState('')
  const [error, setError] = useState('')
  const banksQuery = useQuery({ queryKey: ['banks'], queryFn: listBanks, staleTime: 60 * 60 * 1000 })
  const lookup = useMutation({
    mutationFn: () => lookupAccount(bankCode, accountNumber),
    onSuccess: (result) => {
      setAccountName(result.account_name)
      setError('')
    },
    onError: () => setError('Could not resolve the account. Enter the name manually below.'),
  })
  const mutation = useMutation({
    mutationFn: () => {
      const bank = banksQuery.data?.banks.find((item) => item.code === bankCode)
      return createBeneficiary({
        name: accountName,
        category: 'family',
        bank_code: bankCode,
        bank_name: bank?.name ?? '',
        account_number: accountNumber,
        account_name: accountName,
      })
    },
    onSuccess: onSaved,
    onError: (err) => setError(err instanceof ApiError ? (Object.values(err.fields ?? {})[0] ?? err.message) : (err as Error).message),
  })
  return (
    <div className="space-y-5">
      <DestinationSelect
        label="Bank Name *"
        value={bankCode}
        onChange={(event) => {
          setBankCode(event.target.value)
          setAccountName('')
        }}
      >
        <option value="">{banksQuery.isLoading ? 'Loading banks…' : 'e.g Access bank'}</option>
        {(banksQuery.data?.banks ?? []).map((bank) => (
          <option key={`${bank.code}-${bank.name}`} value={bank.code}>{bank.name}</option>
        ))}
      </DestinationSelect>
      <DestinationField
        label="Account Number (10 Digits)"
        placeholder="e.g 1234567898"
        inputMode="numeric"
        maxLength={10}
        value={accountNumber}
        onChange={(event) => {
          const value = event.target.value.replace(/\D/g, '').slice(0, 10)
          setAccountNumber(value)
          setAccountName('')
          if (bankCode && value.length === 10) lookup.mutate()
        }}
      />
      {lookup.isPending && (
        <p className="flex items-center gap-1.5 text-[12px] text-[#6F7472]">
          <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> Resolving account…
        </p>
      )}
      {accountName && (
        <p className="flex items-center gap-1.5 text-[13px] font-medium text-[#0F9523]">
          {accountName}
          <span className="grid size-4 place-items-center rounded-full bg-[#0F9523] text-white">
            <Check className="size-2.5" strokeWidth={3} aria-hidden="true" />
          </span>
        </p>
      )}
      {!accountName && accountNumber.length === 10 && !lookup.isPending && (
        <>
          <button
            type="button"
            onClick={() => lookup.mutate()}
            className="text-[13px] font-medium text-[#33A7F5] hover:underline"
          >
            Look up account name
          </button>
          <DestinationField label="Account Name" placeholder="Name on the account" value={accountName} onChange={(event) => setAccountName(event.target.value)} />
        </>
      )}
      <StepError error={error || lookup.error || mutation.error} />
      <button
        type="button"
        onClick={() => {
          if (!bankCode) return setError('Choose a bank.')
          if (!/^\d{10}$/.test(accountNumber)) return setError('Enter a 10-digit account number.')
          if (!accountName.trim()) return setError('Look up or enter the account name.')
          setError('')
          mutation.mutate()
        }}
        disabled={mutation.isPending}
        className="flex h-[52px] w-full items-center justify-center rounded-[10px] bg-[#33A7F5] text-[15px] font-medium text-white hover:bg-[#1E9AE8] disabled:opacity-60"
      >
        {mutation.isPending ? 'Saving…' : 'Add beneficiary'}
      </button>
    </div>
  )
}

function RuleStep({
  wallets,
  beneficiaries,
  usedWalletIds,
  usedBeneficiaryIds,
  onSaved,
}: {
  wallets: { id: string; name: string }[]
  beneficiaries: { id: string; name: string }[]
  usedWalletIds: Set<string>
  usedBeneficiaryIds: Set<string>
  onSaved: () => void
}) {
  const availableWallets = wallets.filter((wallet) => !usedWalletIds.has(wallet.id))
  const availableBeneficiaries = beneficiaries.filter((item) => !usedBeneficiaryIds.has(item.id))
  const [destinationType, setDestinationType] = useState<'wallet' | 'beneficiary'>(
    availableWallets.length ? 'wallet' : 'beneficiary',
  )
  const [destinationId, setDestinationId] = useState(
    availableWallets[0]?.id ?? availableBeneficiaries[0]?.id ?? '',
  )
  const [name, setName] = useState('')
  const [method, setMethod] = useState<'fixed' | 'percentage'>('percentage')
  const [value, setValue] = useState('')
  const [priority, setPriority] = useState('1')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  const options = destinationType === 'wallet' ? availableWallets : availableBeneficiaries
  const mutation = useMutation({
    mutationFn: async () => {
      if (!destinationId) throw new Error('Choose a destination.')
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
      const created = await createRule({
        name: name.trim() || (method === 'percentage' ? `${Number(value)}% split` : 'Fixed split'),
        destination_type: destinationType,
        wallet_id: destinationType === 'wallet' ? destinationId : null,
        beneficiary_id: destinationType === 'beneficiary' ? destinationId : null,
        method,
        value: ruleValue,
        priority: Number(priority) || 1,
      })
      await activateRule(created.rule.id)
      return created
    },
    onSuccess: () => {
      setSaved(true)
      onSaved()
    },
    onError: (err) => setError(err instanceof ApiError ? (Object.values(err.fields ?? {})[0] ?? err.message) : (err as Error).message),
  })

  if (saved) {
    return (
      <div className="rounded-[16px] border border-[#0F9523]/30 bg-[#F6FFF8] p-6 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-[#0F9523] text-white">
          <Check className="size-6" strokeWidth={3} aria-hidden="true" />
        </span>
        <p className="mt-4 text-[16px] font-semibold text-[#101828]">Split rule created</p>
        <p className="mt-1 text-[13px] leading-relaxed text-[#475467]">
          Your rule is active and will run automatically on your next payday.
        </p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            to="/dashboard"
            className="flex h-[44px] items-center justify-center rounded-[10px] bg-[#33A7F5] px-5 text-[14px] font-medium text-white hover:bg-[#1E9AE8]"
          >
            Go to dashboard
          </Link>
          <Link
            to="/rules"
            className="flex h-[44px] items-center justify-center rounded-[10px] border border-[#D0D5DD] px-5 text-[14px] font-medium text-[#344054] hover:bg-[#F9FAFB]"
          >
            View split rules
          </Link>
        </div>
      </div>
    )
  }

  if (options.length === 0) {
    const otherType = destinationType === 'wallet' ? 'beneficiary' : 'wallet'
    const otherOptions = destinationType === 'wallet' ? availableBeneficiaries : availableWallets
    return (
      <div className="rounded-[14px] border border-dashed border-[#D0D5DD] p-6 text-center">
        <p className="text-[14px] font-semibold text-[#101718]">
          {otherOptions.length ? `Every ${destinationType} already has a rule` : 'Add a destination first'}
        </p>
        <p className="mt-1 text-[13px] text-[#6F7472]">
          {otherOptions.length
            ? `Switch to a ${otherType} to create a split rule for it.`
            : 'Create a wallet or beneficiary in the previous steps, then come back to set a split rule.'}
        </p>
        {otherOptions.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setDestinationType(otherType)
              setDestinationId(otherOptions[0]?.id ?? '')
            }}
            className="mt-4 text-[13px] font-medium text-[#33A7F5] hover:underline"
          >
            Use a {otherType}
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        {(['wallet', 'beneficiary'] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setDestinationType(value)
              setDestinationId((value === 'wallet' ? availableWallets : availableBeneficiaries)[0]?.id ?? '')
            }}
            className={cn(
              'h-[48px] rounded-[10px] border text-[14px] font-medium capitalize transition-colors',
              destinationType === value ? 'border-[#33A7F5] bg-[#EAF6FF] text-[#101828]' : 'border-[#D0D5DD] text-[#475467] hover:bg-[#F9FAFB]',
            )}
          >
            {value}
          </button>
        ))}
      </div>
      <DestinationSelect label="Choose Destination" value={destinationId} onChange={(event) => setDestinationId(event.target.value)}>
        {options.map((item) => (
          <option key={item.id} value={item.id}>{item.name}</option>
        ))}
      </DestinationSelect>
      <DestinationField label="Rule Name" placeholder="e.g Emergency savings" value={name} onChange={(event) => setName(event.target.value)} />
      <div className="grid gap-5 sm:grid-cols-3">
        <DestinationSelect label="Allocation Method" value={method} onChange={(event) => setMethod(event.target.value as 'fixed' | 'percentage')}>
          <option value="percentage">Percentage</option>
          <option value="fixed">Fix Amount</option>
        </DestinationSelect>
        <DestinationField
          label={method === 'percentage' ? 'Percent (%)' : 'Amount (₦)'}
          placeholder={method === 'percentage' ? 'e.g 20' : 'e.g 50,000'}
          inputMode="decimal"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <DestinationField
          label="Priority"
          placeholder="1"
          inputMode="numeric"
          maxLength={2}
          value={priority}
          onChange={(event) => setPriority(event.target.value.replace(/\D/g, '').slice(0, 2))}
          hint="1 runs first."
        />
      </div>
      <StepError error={error || mutation.error} />
      <button
        type="button"
        onClick={() => {
          setError('')
          mutation.mutate()
        }}
        disabled={mutation.isPending}
        className="flex h-[52px] w-full items-center justify-center rounded-[10px] bg-[#33A7F5] text-[15px] font-medium text-white hover:bg-[#1E9AE8] disabled:opacity-60"
      >
        {mutation.isPending ? 'Activating…' : 'Create & activate rule'}
      </button>
    </div>
  )
}
