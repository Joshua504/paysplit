import { useEffect, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  Briefcase,
  Check,
  ChevronDown,
  FileText,
  Landmark,
  LoaderCircle,
  PiggyBank,
  RefreshCw,
  UsersRound,
  WalletCards,
} from 'lucide-react'
import headerBg from '@/assets/setup-header.png'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { ApiError } from '@/lib/api'
import { parseNairaToKobo } from '@/lib/money'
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
  type Beneficiary,
  type IncomeProfile,
} from '@/features/destinations/api'

const steps = [
  { key: 'income', title: 'Income', subtitle: 'Salary Info', heading: 'Salary Income Source', icon: Briefcase },
  { key: 'account', title: 'Link Account', subtitle: 'Payroll Source', heading: 'Add a payment method', icon: Landmark },
  { key: 'wallet', title: 'Wallets', subtitle: 'Savings Pocket', heading: 'Create First Wallet', icon: PiggyBank },
  { key: 'recipient', title: 'Recipients', subtitle: 'Beneficiary', heading: 'Create First Recipient/Beneficiary', icon: FileText },
  { key: 'rule', title: 'Rules', subtitle: 'Split Strategy', heading: 'Create First Split Rule', icon: RefreshCw },
] as const

export function SetupChecklistPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [step, setStep] = useState(0)

  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [])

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
  const rulesQuery = useQuery({ queryKey: ['rules'], queryFn: async () => (await listRules()).rules })

  const income = incomeQuery.data?.income_profile ?? null
  const salaryAccount = salaryQuery.data?.salary_account ?? null
  const wallets = walletsQuery.data ?? []
  const beneficiaries = beneficiariesQuery.data ?? []
  const existingRules = rulesQuery.data ?? []
  const usedWalletIds = new Set(existingRules.map((rule) => rule.wallet_id).filter((id): id is string => Boolean(id)))
  const usedBeneficiaryIds = new Set(
    existingRules.map((rule) => rule.beneficiary_id).filter((id): id is string => Boolean(id)),
  )

  const next = () => setStep((current) => Math.min(steps.length - 1, current + 1))
  const back = () => setStep((current) => Math.max(0, current - 1))
  const finish = () => navigate('/dashboard', { replace: true })
  const skip = () => (step === steps.length - 1 ? finish() : next())

  const visibleSteps = step === 1 ? steps : steps.filter((item) => item.key !== 'account')
  const activeKey = steps[step].key
  const activeIndex = Math.max(0, visibleSteps.findIndex((item) => item.key === activeKey))

  return (
    <div className="relative min-h-dvh bg-[#FBFDFF]">
      <div aria-hidden="true" inert className="pointer-events-none select-none">
        <DashboardPage navMode="kyc" hideSetupChecklist />
      </div>

      <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40">
        <div className="flex min-h-full items-center justify-center p-4">
          <div
            data-testid="setup-modal"
            className="my-auto w-full max-w-[678px] overflow-hidden rounded-[20px] bg-white shadow-[0_8px_8px_-4px_rgba(16,24,40,0.04),0_20px_24px_-4px_rgba(16,24,40,0.10)]"
          >
            <div className="relative h-[120px] w-full overflow-hidden bg-white">
              <img
                src={headerBg}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 size-full object-cover"
              />
              <div className="relative flex h-full flex-col items-center pt-12">
                <h1 className="text-[24px] font-semibold leading-7 tracking-[-0.01em] text-[#101828]">
                  Configure your Salary Partitions
                </h1>
                <p className="mt-1 text-[14px] leading-5 text-[#475467]">
                  Complete 5 steps to activate automated payroll distribution.
                </p>
              </div>
            </div>

            <div className="px-6">
              <div className="no-scrollbar overflow-x-auto">
                <div className="mx-auto flex w-max justify-center gap-[10px]">
                {visibleSteps.map((item, index) => {
                  const Icon = item.icon
                  const active = index === activeIndex
                  const completed = index <= activeIndex
                  return (
                    <div key={item.key} className="relative w-[114px] text-center">
                      <div
                        className={cn(
                          'mx-auto grid size-12 place-items-center rounded-[12px]',
                          completed
                            ? 'bg-[#D2EDFF] text-[#33A7F5]'
                            : 'border border-[#EAECF0] bg-white text-[#98A2B3]',
                        )}
                      >
                        <Icon className="size-6" aria-hidden="true" />
                      </div>
                      {index < activeIndex && (
                        <>
                          <span className="absolute left-[calc(50%+24px)] top-[23px] h-0.5 w-9 bg-[#33A7F5]" aria-hidden="true" />
                          <span className="absolute left-[calc(50%+57px)] top-[21px] size-1.5 rounded-full bg-[#33A7F5]" aria-hidden="true" />
                        </>
                      )}
                      <p className={cn('mt-2 text-[16px] leading-[19px]', active ? 'text-[#101828]' : 'text-[#1C1C1C]')}>
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-[12px] leading-[14px] text-[#525252]">{item.subtitle}</p>
                    </div>
                  )
                })}
                </div>
              </div>

              {step === 0 && (
                <IncomeStep
                  key={income?.updated_at ?? 'new'}
                  initial={income}
                  onNext={next}
                  onSkip={skip}
                  onSaved={() => queryClient.invalidateQueries({ queryKey: ['income-profile'] })}
                />
              )}
              {step === 1 && (
                <AccountStep
                  account={salaryAccount}
                  payday={income?.payday ?? null}
                  onNext={next}
                  onSkip={skip}
                  onSaved={() => queryClient.invalidateQueries({ queryKey: ['salary-account'] })}
                />
              )}
              {step === 2 && (
                <WalletStep
                  onNext={next}
                  onBack={back}
                  onSaved={() => queryClient.invalidateQueries({ queryKey: ['wallets'] })}
                />
              )}
              {step === 3 && (
                <BeneficiaryStep
                  onNext={next}
                  onBack={back}
                  onSaved={() => queryClient.invalidateQueries({ queryKey: ['beneficiaries'] })}
                />
              )}
              {step === 4 && (
                <RuleStep
                  wallets={wallets}
                  beneficiaries={beneficiaries}
                  usedWalletIds={usedWalletIds}
                  usedBeneficiaryIds={usedBeneficiaryIds}
                  onFinish={finish}
                  onSkip={skip}
                  onSaved={() => queryClient.invalidateQueries({ queryKey: ['rules'] })}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function FieldLabel({ children }: { children: ReactNode }) {
  return <span className="block text-[14px] font-medium leading-5 text-[#344054]">{children}</span>
}

const inputClass =
  'mt-1.5 h-[60px] w-full rounded-[12px] border border-[#D0D5DD] bg-white px-4 text-[16px] text-[#101828] outline-none transition-colors placeholder:text-[#9EA2AE] focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15'

function StepActions({
  leftLabel,
  onLeft,
  rightLabel,
  loading,
  disabled,
}: {
  leftLabel: string
  onLeft: () => void
  rightLabel: string
  loading?: boolean
  disabled?: boolean
}) {
  return (
    <div className="-mx-6 mt-6 border-t border-[#EAECF0] px-6 pb-6 pt-6">
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={onLeft}
          className="h-[60px] flex-1 rounded-[12px] border border-[#D0D5DD] bg-white px-3 text-[14px] font-normal text-[#344054] transition-colors hover:bg-[#F9FAFB] sm:text-[16px]"
        >
          {leftLabel}
        </button>
        <button
          type="submit"
          disabled={loading || disabled}
          className="h-[60px] flex-1 rounded-[12px] bg-[#33A7F5] px-3 text-[14px] font-medium text-white transition-colors hover:bg-[#1E9AE8] disabled:pointer-events-none disabled:opacity-60 sm:text-[16px]"
        >
          {loading ? 'Please wait…' : rightLabel}
        </button>
      </div>
    </div>
  )
}

function StepHeading({ children }: { children: ReactNode }) {
  return <h2 className="text-[18px] font-medium leading-7 text-[#101828]">{children}</h2>
}

function FormError({ error }: { error: unknown }) {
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
  onNext,
  onSkip,
  onSaved,
}: {
  initial: IncomeProfile | null
  onNext: () => void
  onSkip: () => void
  onSaved: () => void
}) {
  const [employer, setEmployer] = useState(initial?.employer_name ?? '')
  const [amount, setAmount] = useState(
    initial?.monthly_amount ? (initial.monthly_amount / 100).toLocaleString('en-NG') : '',
  )
  const [payday, setPayday] = useState(initial?.payday ? String(initial.payday) : '28')
  const [error, setError] = useState('')

  const mutation = useMutation({
    mutationFn: () => {
      const monthly = parseNairaToKobo(amount)
      if (!employer.trim()) throw new Error('Enter your employer.')
      if (!monthly || monthly <= 0) throw new Error('Enter your monthly salary amount.')
      const day = Number(payday)
      if (!day || day < 1 || day > 31) throw new Error('Choose a payday between 1 and 31.')
      return saveIncomeProfile({
        income_source: 'salary',
        employer_name: employer.trim(),
        monthly_amount: monthly,
        payday: day,
      })
    },
    onSuccess: () => {
      onSaved()
      onNext()
    },
    onError: (err) => setError(err instanceof ApiError ? (Object.values(err.fields ?? {})[0] ?? err.message) : (err as Error).message),
  })

  return (
    <form
      className="mt-5"
      onSubmit={(event) => {
        event.preventDefault()
        setError('')
        mutation.mutate()
      }}
    >
      <StepHeading>Salary Income Source</StepHeading>

      <label className="mt-5 block">
        <FieldLabel>Employer</FieldLabel>
        <input
          className={inputClass}
          placeholder="Talent Nation"
          value={employer}
          onChange={(event) => setEmployer(event.target.value)}
        />
      </label>

      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <label className="block">
          <FieldLabel>Monthly Salary Amount</FieldLabel>
          <input
            className={inputClass}
            placeholder="₦850,000"
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        </label>
        <label className="block">
          <FieldLabel>Expected Payday Day of Month</FieldLabel>
          <span className="relative mt-1.5 block">
            <select
              value={payday}
              onChange={(event) => setPayday(event.target.value)}
              className="h-[60px] w-full appearance-none rounded-[12px] border border-[#D0D5DD] bg-white px-4 pr-11 text-[16px] text-[#101828] outline-none focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15"
            >
              {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => (
                <option key={day} value={day}>
                  {day}
                  {day === 1 || day === 21 || day === 31 ? 'st' : day === 2 || day === 22 ? 'nd' : day === 3 || day === 23 ? 'rd' : 'th'}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-4 top-1/2 size-5 -translate-y-1/2 text-[#667085]" aria-hidden="true" />
          </span>
        </label>
      </div>

      <FormError error={error || mutation.error} />
      <StepActions leftLabel="Skip" onLeft={onSkip} rightLabel="Next" loading={mutation.isPending} />
    </form>
  )
}

function AccountStep({
  account,
  payday,
  onNext,
  onSkip,
  onSaved,
}: {
  account: { account_number: string; bank_name: string; account_name: string; status: string } | null
  payday: number | null
  onNext: () => void
  onSkip: () => void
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
    onSuccess: () => {
      onSaved()
      onNext()
    },
    onError: (err) => setError(err instanceof ApiError ? (Object.values(err.fields ?? {})[0] ?? err.message) : (err as Error).message),
  })

  if (account) {
    return (
      <form
        className="mt-5"
        onSubmit={(event) => {
          event.preventDefault()
          setError('')
          mutation.mutate()
        }}
      >
        <StepHeading>Add a payment method</StepHeading>
        <div className="mt-5 rounded-[14px] border border-[#0F9523]/30 bg-[#F6FFF8] p-5">
          <p className="flex items-center gap-2 text-[14px] font-semibold text-[#0F7A22]">
            <Check className="size-4" strokeWidth={3} aria-hidden="true" />
            Salary account active
          </p>
          <p className="mt-3 text-[22px] font-semibold tracking-[0.02em] text-[#101828]">{account.account_number}</p>
          <p className="mt-1 text-[13px] text-[#475467]">
            {account.bank_name} · {account.account_name}
          </p>
        </div>
        <p className="mt-5 text-[13px] leading-relaxed text-[#475467]">
          Share this reserved account with your employer. Your salary lands here and PaySplit splits it automatically.
        </p>
        <FormError error={error || mutation.error} />
        <StepActions leftLabel="Skip" onLeft={onSkip} rightLabel="Next" loading={mutation.isPending} />
      </form>
    )
  }

  return (
    <form
      className="mt-5"
      onSubmit={(event) => {
        event.preventDefault()
        setError('')
        mutation.mutate()
      }}
    >
      <StepHeading>Add a payment method</StepHeading>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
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
            Card payment
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-[#667085]">Providus Bank · PaySplit</p>
          <p className="mt-1 text-[11px] font-medium text-[#A0A5A3]">Coming soon</p>
        </div>
      </div>

      <label className="mt-5 block">
        <FieldLabel>BVN</FieldLabel>
        <input
          className={inputClass}
          placeholder="Enter your 11-digit BVN"
          inputMode="numeric"
          maxLength={11}
          value={bvn}
          onChange={(event) => setBvn(event.target.value.replace(/\D/g, '').slice(0, 11))}
        />
      </label>

      <FormError error={error || mutation.error} />
      <StepActions leftLabel="Skip" onLeft={onSkip} rightLabel="Link Account" loading={mutation.isPending} />
    </form>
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

function WalletStep({ onNext, onBack, onSaved }: { onNext: () => void; onBack: () => void; onSaved: () => Promise<void> }) {
  const [name, setName] = useState('')
  const [category, setCategory] = useState('emergency')
  const [target, setTarget] = useState('')
  const [noTarget, setNoTarget] = useState(false)
  const [accent, setAccent] = useState<Accent>('green')
  const [error, setError] = useState('')

  const mutation = useMutation({
    mutationFn: () => {
      if (!name.trim()) throw new Error('Enter a wallet name.')
      const targetKobo = target ? parseNairaToKobo(target) : null
      if (!noTarget && target && (!targetKobo || targetKobo <= 0)) throw new Error('Enter a valid target amount.')
      return createWallet({ name: name.trim(), category, target_amount: noTarget ? null : targetKobo, accent_color: accent })
    },
    onSuccess: () => {
      void onSaved().catch(() => undefined)
      onNext()
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'wallet_name_taken') {
        void onSaved().catch(() => undefined)
        onNext()
        return
      }
      setError(err instanceof ApiError ? (Object.values(err.fields ?? {})[0] ?? err.message) : (err as Error).message)
    },
  })

  return (
    <form
      className="mt-5"
      onSubmit={(event) => {
        event.preventDefault()
        setError('')
        mutation.mutate()
      }}
    >
      <StepHeading>Create First Wallet</StepHeading>

      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <label className="block">
          <FieldLabel>Wallet Name *</FieldLabel>
          <input
            className={inputClass}
            placeholder="e.g Children school fees"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="block">
          <FieldLabel>Select Category</FieldLabel>
          <span className="relative mt-1.5 block">
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="h-[60px] w-full appearance-none rounded-[12px] border border-[#D0D5DD] bg-white px-4 pr-11 text-[16px] text-[#101828] outline-none focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15"
            >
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
            </select>
            <ChevronDown className="pointer-events-none absolute right-4 top-1/2 size-5 -translate-y-1/2 text-[#667085]" aria-hidden="true" />
          </span>
        </label>
      </div>

      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <div>
          <label className="block">
            <FieldLabel>Budget Target Amount (₦)</FieldLabel>
            <input
              className={cn(inputClass, noTarget && 'cursor-not-allowed bg-[#F9FAFB] text-[#98A2B3]')}
              placeholder="e.g ₦1,500,000"
              inputMode="decimal"
              value={target}
              disabled={noTarget}
              onChange={(event) => setTarget(event.target.value)}
            />
          </label>
          <label className="mt-2 flex w-fit items-center gap-2 text-[14px] leading-5 text-[#344054]">
            <input
              type="checkbox"
              checked={noTarget}
              onChange={(event) => {
                setNoTarget(event.target.checked)
                if (event.target.checked) setTarget('')
              }}
              className="size-4 rounded border-[#D0D5DD] accent-[#33A7F5]"
            />
            No Targeted Amount
          </label>
        </div>
        <label className="block">
          <FieldLabel>Accent Color</FieldLabel>
          <span className="relative mt-1.5 block">
            <span
              className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 rounded-full"
              style={{ backgroundColor: accents.find((item) => item.value === accent)?.color }}
            />
            <select
              value={accent}
              onChange={(event) => setAccent(event.target.value as Accent)}
              className="h-[60px] w-full appearance-none rounded-[12px] border border-[#D0D5DD] bg-white pl-12 pr-11 text-[16px] text-[#101828] outline-none focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15"
            >
              {accents.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-4 top-1/2 size-5 -translate-y-1/2 text-[#667085]" aria-hidden="true" />
          </span>
        </label>
      </div>

      <FormError error={error || mutation.error} />
      <StepActions leftLabel="Go Back" onLeft={onBack} rightLabel="Next" loading={mutation.isPending} />
    </form>
  )
}

function BeneficiaryStep({ onNext, onBack, onSaved }: { onNext: () => void; onBack: () => void; onSaved: () => Promise<void> }) {
  const queryClient = useQueryClient()
  const [bankCode, setBankCode] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [accountName, setAccountName] = useState('')
  const [category, setCategory] = useState('family')
  const [narration, setNarration] = useState('')
  const [error, setError] = useState('')

  const banksQuery = useQuery({ queryKey: ['banks'], queryFn: listBanks, staleTime: 60 * 60 * 1000 })
  const lookup = useMutation({
    mutationFn: () => lookupAccount(bankCode, accountNumber),
    onSuccess: (result) => setAccountName(result.account_name),
    onError: () => setError('Could not resolve the account. Enter the name manually below.'),
  })
  const mutation = useMutation({
    mutationFn: () => {
      if (!bankCode) throw new Error('Choose a bank.')
      if (!/^\d{10}$/.test(accountNumber)) throw new Error('Enter a 10-digit account number.')
      if (!accountName.trim()) throw new Error('Look up or enter the account name.')
      const bank = banksQuery.data?.banks.find((item) => item.code === bankCode)
      return createBeneficiary({
        name: accountName,
        category,
        bank_code: bankCode,
        bank_name: bank?.name ?? '',
        account_number: accountNumber,
        account_name: accountName,
        narration,
      })
    },
    onSuccess: ({ beneficiary }) => {
      queryClient.setQueryData<Beneficiary[]>(['beneficiaries'], (current = []) =>
        current.some((item) => item.id === beneficiary.id) ? current : [...current, beneficiary],
      )
      void onSaved().catch(() => undefined)
      onNext()
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'beneficiary_exists') {
        void onSaved().catch(() => undefined)
        onNext()
        return
      }
      setError(err instanceof ApiError ? (Object.values(err.fields ?? {})[0] ?? err.message) : (err as Error).message)
    },
  })

  const runLookup = (bank: string, account: string) => {
    if (bank && /^\d{10}$/.test(account)) lookup.mutate()
  }

  return (
    <form
      className="mt-5"
      onSubmit={(event) => {
        event.preventDefault()
        setError('')
        mutation.mutate()
      }}
    >
      <StepHeading>Create First Recipient/Beneficiary</StepHeading>

      <label className="mt-5 block">
        <FieldLabel>Bank Name *</FieldLabel>
        <span className="relative mt-1.5 block">
          <select
            value={bankCode}
            onChange={(event) => {
              const value = event.target.value
              setBankCode(value)
              setAccountName('')
              runLookup(value, accountNumber)
            }}
            className="h-[60px] w-full appearance-none rounded-[12px] border border-[#D0D5DD] bg-white px-4 pr-11 text-[16px] text-[#101828] outline-none focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15"
          >
            <option value="">{banksQuery.isLoading ? 'Loading banks…' : 'e.g Access bank'}</option>
            {(banksQuery.data?.banks ?? []).map((bank) => (
              <option key={`${bank.code}-${bank.name}`} value={bank.code}>{bank.name}</option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-4 top-1/2 size-5 -translate-y-1/2 text-[#667085]" aria-hidden="true" />
        </span>
      </label>

      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <label className="block">
          <FieldLabel>Account Number (10 Digits)</FieldLabel>
          <input
            className={inputClass}
            placeholder="e.g 1234567898"
            inputMode="numeric"
            maxLength={10}
            value={accountNumber}
            onChange={(event) => {
              const value = event.target.value.replace(/\D/g, '').slice(0, 10)
              setAccountNumber(value)
              setAccountName('')
              runLookup(bankCode, value)
            }}
          />
        </label>
        <label className="block">
          <FieldLabel>Select Category</FieldLabel>
          <span className="relative mt-1.5 block">
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="h-[60px] w-full appearance-none rounded-[12px] border border-[#D0D5DD] bg-white px-4 pr-11 text-[16px] text-[#101828] outline-none focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15"
            >
              {[
                ['family', 'Family'],
                ['personal', 'Personal'],
                ['rent', 'Rent'],
                ['utilities', 'Utilities'],
                ['education', 'Education'],
                ['bills', 'Bills'],
                ['other', 'Other'],
              ].map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-4 top-1/2 size-5 -translate-y-1/2 text-[#667085]" aria-hidden="true" />
          </span>
        </label>
      </div>

      {lookup.isPending && (
        <p className="mt-3 flex items-center gap-1.5 text-[12px] text-[#6F7472]">
          <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> Resolving account…
        </p>
      )}
      {accountName && (
        <p className="mt-3 flex items-center gap-1.5 text-[13px] font-medium text-[#0F9523]">
          {accountName}
          <span className="grid size-4 place-items-center rounded-full bg-[#0F9523] text-white">
            <Check className="size-2.5" strokeWidth={3} aria-hidden="true" />
          </span>
        </p>
      )}
      {!accountName && accountNumber.length === 10 && !lookup.isPending && (
        <input
          className={inputClass}
          placeholder="Account name"
          value={accountName}
          onChange={(event) => setAccountName(event.target.value)}
        />
      )}

      <label className="mt-5 block">
        <FieldLabel>Payment Narration / Reference Note (optional)</FieldLabel>
        <input
          className={inputClass}
          placeholder="e.g., payment for rent"
          value={narration}
          onChange={(event) => setNarration(event.target.value)}
        />
      </label>

      <FormError error={error || lookup.error || mutation.error} />
      <StepActions leftLabel="Go Back" onLeft={onBack} rightLabel="Create Split Rule" loading={mutation.isPending} />
    </form>
  )
}

function RuleStep({
  wallets,
  beneficiaries,
  usedWalletIds,
  usedBeneficiaryIds,
  onFinish,
  onSkip,
  onSaved,
}: {
  wallets: { id: string; name: string }[]
  beneficiaries: { id: string; name: string }[]
  usedWalletIds: Set<string>
  usedBeneficiaryIds: Set<string>
  onFinish: () => void
  onSkip: () => void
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
  const [method, setMethod] = useState<'percentage' | 'fixed'>('fixed')
  const [value, setValue] = useState('')
  const [priority, setPriority] = useState('10')
  const [name, setName] = useState('')
  const [error, setError] = useState('')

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
      onSaved()
      onFinish()
    },
    onError: (err) => setError(err instanceof ApiError ? (Object.values(err.fields ?? {})[0] ?? err.message) : (err as Error).message),
  })

  if (options.length === 0) {
    return (
      <div className="mt-5">
        <StepHeading>Create First Split Rule</StepHeading>
        <div className="mt-5 rounded-[14px] border border-dashed border-[#D0D5DD] p-6 text-center">
          <p className="text-[14px] font-semibold text-[#101828]">
            {availableWallets.length || availableBeneficiaries.length
              ? 'Choose another destination'
              : 'Add a destination first'}
          </p>
          <p className="mt-1 text-[13px] text-[#6F7472]">
            {availableWallets.length || availableBeneficiaries.length
              ? 'Every destination of this type already has a rule.'
              : 'Create a wallet or beneficiary in the previous steps, then come back to set a split rule.'}
          </p>
        </div>
        <div className="-mx-6 mt-6 border-t border-[#EAECF0] px-6 pb-6 pt-6">
          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={onSkip}
              className="h-[60px] flex-1 rounded-[12px] border border-[#D0D5DD] bg-white px-3 text-[14px] text-[#344054] hover:bg-[#F9FAFB] sm:text-[16px]"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={onFinish}
              className="h-[60px] flex-1 rounded-[12px] bg-[#33A7F5] px-3 text-[14px] font-medium text-white hover:bg-[#1E9AE8] sm:text-[16px]"
            >
              Complete Setup &amp; Launch Dashboard
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <form
      className="mt-5"
      onSubmit={(event) => {
        event.preventDefault()
        setError('')
        mutation.mutate()
      }}
    >
      <StepHeading>Create First Split Rule</StepHeading>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <FieldLabel>Rule Name *</FieldLabel>
          <input
            className={inputClass}
            placeholder="e.g Payment for gbese"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="block">
          <FieldLabel>Priority</FieldLabel>
          <input
            className={inputClass}
            placeholder="10"
            inputMode="numeric"
            maxLength={2}
            value={priority}
            onChange={(event) => setPriority(event.target.value.replace(/\D/g, '').slice(0, 2))}
          />
        </label>
      </div>

      <fieldset className="mt-4">
        <legend><FieldLabel>Destination Type *</FieldLabel></legend>
        <div role="radiogroup" aria-label="Destination Type *" className="mt-2 grid grid-cols-2 gap-2">
          {([
            { value: 'wallet', title: 'Move to Wallet', description: 'Internal budget, savings account', Icon: WalletCards },
            { value: 'beneficiary', title: 'Send to Beneficiary', description: 'External bank payout', Icon: UsersRound },
          ] as const).map(({ value, title, description, Icon }) => {
            const selected = destinationType === value
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  setDestinationType(value)
                  setDestinationId((value === 'wallet' ? availableWallets : availableBeneficiaries)[0]?.id ?? '')
                }}
                className={cn(
                  'flex h-[68px] min-w-0 items-center gap-2 rounded-[12px] border px-3 text-left transition-colors',
                  selected ? 'border-[#667085] ring-1 ring-[#667085] bg-white' : 'border-[#EAECF0] bg-white hover:border-[#D0D5DD]',
                )}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-[9px] bg-[#F2F4F7] text-[#667085]">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-medium leading-4 text-[#101828] sm:text-[13px]">{title}</span>
                  <span className="block truncate text-[10px] leading-4 text-[#667085] sm:text-[11px]">{description}</span>
                </span>
                <span className={cn('grid size-4 shrink-0 place-items-center rounded-full border', selected ? 'border-[#101828]' : 'border-[#D0D5DD')} aria-hidden="true">
                  {selected && <span className="size-2 rounded-full bg-[#101828]" />}
                </span>
              </button>
            )
          })}
        </div>
      </fieldset>

      <label className="mt-4 block">
        <FieldLabel>{destinationType === 'wallet' ? 'Select Wallet *' : 'Select Beneficiary *'}</FieldLabel>
        <span className="relative mt-1.5 block">
          <select
            value={destinationId}
            onChange={(event) => setDestinationId(event.target.value)}
            className="h-[60px] w-full appearance-none rounded-[12px] border border-[#D0D5DD] bg-white px-4 pr-11 text-[16px] text-[#101828] outline-none focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15"
          >
            {options.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-4 top-1/2 size-5 -translate-y-1/2 text-[#667085]" aria-hidden="true" />
        </span>
      </label>

      <fieldset className="mt-4">
        <legend><FieldLabel>Allocation Method &amp; Value *</FieldLabel></legend>
        <div className="mt-2 inline-flex rounded-[10px] bg-[#F2F4F7] p-1">
          <button
            type="button"
            aria-pressed={method === 'fixed'}
            onClick={() => setMethod('fixed')}
            className={cn('rounded-[8px] px-3 py-1.5 text-[12px] transition-colors', method === 'fixed' ? 'bg-white font-medium text-[#101828] shadow-sm' : 'text-[#667085]')}
          >
            Fix Amount (₦)
          </button>
          <button
            type="button"
            aria-pressed={method === 'percentage'}
            onClick={() => setMethod('percentage')}
            className={cn('rounded-[8px] px-3 py-1.5 text-[12px] transition-colors', method === 'percentage' ? 'bg-white font-medium text-[#101828] shadow-sm' : 'text-[#667085]')}
          >
            Percentage (%)
          </button>
        </div>
        <label className="mt-2 block">
          <span className="sr-only">{method === 'percentage' ? 'Percent (%)' : 'Amount (₦)'}</span>
          <input
            className={inputClass}
            placeholder={method === 'percentage' ? 'e.g 30%' : 'e.g ₦30,000'}
            inputMode="decimal"
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        </label>
      </fieldset>

      <FormError error={error || mutation.error} />
      <div className="-mx-6 mt-6 border-t border-[#EAECF0] px-6 pb-6 pt-6">
        <button
          type="submit"
          disabled={mutation.isPending}
          className="h-[60px] w-full rounded-[12px] bg-[#33A7F5] px-3 text-[14px] font-medium text-white transition-colors hover:bg-[#1E9AE8] disabled:pointer-events-none disabled:opacity-60 sm:text-[16px]"
        >
          {mutation.isPending ? 'Please wait…' : 'Complete Setup & Launch Dashboard'}
        </button>
        <button type="button" onClick={onSkip} className="sr-only">Skip setup</button>
      </div>
    </form>
  )
}
