import { createElement, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { Check, ChevronRight, Copy, Download, ShieldCheck, Trash2, Wallet as WalletIcon } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { TopNav } from '@/features/dashboard/TopNav'
import { getKYCStatus, updateMe } from '@/features/auth/api'
import { useMe } from '@/features/auth/useSession'
import {
  getIncomeProfile,
  getSalaryAccount,
  listWallets,
  provisionSalaryAccount,
  saveIncomeProfile,
  type Wallet,
} from '@/features/destinations/api'
import {
  accentStyles,
  categoryIcon,
  categoryLabels,
  DestinationDialog,
  DestinationField,
  DialogButton,
  titleCase,
} from '@/features/destinations/ui'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/cn'
import { formatNairaWhole, parseNairaToKobo } from '@/lib/money'
import {
  changePassword,
  closeAccount,
  exportDataUrl,
  getNotificationPreferences,
  updateNotificationPreferences,
  type NotificationPreferences,
} from './api'

export function SettingsPage() {
  return (
    <div className="min-h-dvh bg-[#FBFDFF]">
      <TopNav active="Settings" />

      <main className="mx-auto w-full max-w-[1440px] px-5 pb-12 pt-6">
        <div>
          <div>
            <h1 className="text-[26px] font-normal tracking-[-0.01em] text-[#171918]">Profile &amp; Setting</h1>
            <p className="mt-1 flex items-center gap-1.5 text-[13px]">
              <Link to="/dashboard" className="font-medium text-[#33A7F5] hover:underline">
                Dashboard
              </Link>
              <span className="text-[#BEC2CC]">/</span>
              <span className="text-[#6F7472]">Profile &amp; Setting</span>
            </p>
          </div>
        </div>

        <section className="mt-5 rounded-[30px] border border-[#E4E4E4] bg-white p-3 sm:p-4">
          <div className="grid gap-4 lg:grid-cols-[minmax(330px,420px)_minmax(0,1fr)]">
            <SettingsSidebar />
            <div className="min-w-0 space-y-4">
              <PersonalDetailsSection />
              <IncomeSourceSection />
              <NotificationsSection />
              <SecuritySection />
              <DataAndClosureSection />
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}

function SettingsSidebar() {
  const { data: user } = useMe()
  const queryClient = useQueryClient()
  const salaryQuery = useQuery({ queryKey: ['salary-account'], queryFn: getSalaryAccount })
  const walletsQuery = useQuery({
    queryKey: ['wallets'],
    queryFn: async () => (await listWallets()).wallets,
  })
  const [copied, setCopied] = useState(false)

  const provisionMutation = useMutation({
    mutationFn: () => provisionSalaryAccount({}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['salary-account'] })
    },
  })

  const salaryAccount = salaryQuery.data?.salary_account
  const wallets = walletsQuery.data ?? []
  const fullName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'Your profile'
  const memberSince = user?.created_at
    ? new Date(user.created_at).toLocaleDateString('en-NG', { month: 'long', year: 'numeric' })
    : '—'

  async function copyAccountNumber() {
    if (!salaryAccount) return
    try {
      await navigator.clipboard?.writeText(salaryAccount.account_number)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  return (
    <aside className="space-y-3">
      <section className="rounded-[20px] bg-gradient-to-b from-[#EAF6FF] to-white p-5">
        <div className="flex items-center gap-4">
          <Avatar name={fullName} size="lg" className="size-[68px] border-4 border-white text-lg shadow-sm" />
          <div className="min-w-0">
            <h2 className="truncate text-[23px] font-medium leading-tight text-[#171918]">{fullName}</h2>
            <span className="mt-1 inline-flex items-center gap-1 text-[12px] text-[#6F7472]">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              {titleCase(user?.kyc_status ?? 'not_started')}
            </span>
          </div>
        </div>
        <div className="mt-5 space-y-2 border-t border-[#D8EEFC] pt-4 text-[13px]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[#8A8D8C]">Account ID</span>
            <span className="max-w-[65%] truncate font-medium text-[#171918]" title={user?.id}>{user?.id ?? '—'}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-[#8A8D8C]">Member since</span>
            <span className="font-medium text-[#171918]">{memberSince}</span>
          </div>
        </div>
      </section>

      <section className="rounded-[20px] border border-[#E4E4E4] bg-[#FAFAFA] p-3">
        <h2 className="px-2 py-1 text-[16px] font-medium text-[#171918]">Account Details</h2>
        {salaryQuery.isLoading ? (
          <p className="rounded-[14px] bg-white p-4 text-[13px] text-[#6F7472]">Loading salary account…</p>
        ) : salaryAccount ? (
          <div className="mt-2 rounded-[16px] border border-[#E4E4E4] bg-white p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[12px] text-[#8A8D8C]">Account Number</p>
                <p className="mt-1 break-all text-[26px] font-medium leading-tight tracking-[-0.03em] text-[#171918]">
                  {salaryAccount.account_number}
                </p>
              </div>
              <button
                type="button"
                onClick={copyAccountNumber}
                aria-label={copied ? 'Account number copied' : 'Copy account number'}
                className="grid size-8 shrink-0 place-items-center rounded-lg text-[#171918] hover:bg-[#F4F4F4]"
              >
                {copied ? <Check className="size-4 text-[#0F9523]" /> : <Copy className="size-4" />}
              </button>
            </div>
            <p className="mt-4 text-[12px] text-[#8A8D8C]">Account Name</p>
            <p className="mt-0.5 text-[14px] font-medium text-[#171918]">{salaryAccount.account_name}</p>
            <p className="mt-3 text-[12px] text-[#8A8D8C]">Bank Name</p>
            <p className="mt-0.5 text-[14px] font-medium text-[#171918]">{salaryAccount.bank_name}</p>
          </div>
        ) : (
          <div className="mt-2 rounded-[14px] bg-white p-4">
            <p className="text-[13px] text-[#6F7472]">No salary account linked yet.</p>
            {user?.kyc_status === 'approved' ? (
              <button
                type="button"
                onClick={() => provisionMutation.mutate()}
                disabled={provisionMutation.isPending}
                className="mt-3 text-[13px] font-medium text-[#33A7F5] hover:underline disabled:opacity-60"
              >
                {provisionMutation.isPending ? 'Setting up…' : 'Set up salary account'}
              </button>
            ) : (
              <Link to="/onboarding" className="mt-3 inline-block text-[13px] font-medium text-[#33A7F5] hover:underline">
                Verify your identity
              </Link>
            )}
            {provisionMutation.isError && (
              <p role="alert" className="mt-2 text-[12px] text-[#C94830]">
                {provisionMutation.error instanceof ApiError ? provisionMutation.error.message : 'Could not set up salary account.'}
              </p>
            )}
          </div>
        )}
      </section>

      <section className="rounded-[20px] border border-[#E4E4E4] bg-[#FAFAFA] p-3">
        <h2 className="px-2 py-1 text-[16px] font-medium text-[#171918]">Wallets</h2>
        {walletsQuery.isLoading ? (
          <p className="px-2 py-3 text-[13px] text-[#6F7472]">Loading wallets…</p>
        ) : walletsQuery.isError ? (
          <p className="px-2 py-3 text-[13px] text-[#C94830]">Could not load wallets.</p>
        ) : wallets.length ? (
          <div className="mt-2 space-y-2">
            {wallets.map((wallet) => <WalletSummary key={wallet.id} wallet={wallet} />)}
          </div>
        ) : (
          <Link to="/wallets" className="mt-2 flex items-center gap-2 rounded-[14px] bg-white p-4 text-[13px] text-[#6F7472] hover:text-[#33A7F5]">
            <WalletIcon className="size-4" aria-hidden="true" />
            Create your first wallet
            <ChevronRight className="ml-auto size-4" aria-hidden="true" />
          </Link>
        )}
      </section>

      <section className="rounded-[20px] border border-[#E4E4E4] bg-white p-4">
        <h2 className="text-[16px] font-medium text-[#171918]">Here to help</h2>
        <p className="mt-2 text-[12px] leading-relaxed text-[#8A8D8C]">
          Questions about your account? Visit the dashboard for the latest account and payment updates.
        </p>
        <Link to="/dashboard" className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-[#33A7F5] hover:underline">
          Go to dashboard <ChevronRight className="size-3.5" aria-hidden="true" />
        </Link>
      </section>
    </aside>
  )
}

function WalletSummary({ wallet }: { wallet: Wallet }) {
  const accent = accentStyles[wallet.accent_color] ?? accentStyles.green
  return (
    <Link
      to={`/wallets/${wallet.id}`}
      className={cn('flex min-w-0 items-center gap-2.5 rounded-[16px] px-3 py-3 transition-colors hover:brightness-[0.98]', accent.card)}
    >
      <span className={cn('grid size-10 shrink-0 place-items-center rounded-[8px] text-white', accent.icon)}>
        {createElement(categoryIcon(wallet.category), { className: 'size-5', 'aria-hidden': true })}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-[#171918]">{wallet.name}</span>
        <span className="block truncate text-[11px] text-[#6F7472]">
          {categoryLabels[wallet.category] ?? titleCase(wallet.category)}
        </span>
      </span>
      <span className="whitespace-nowrap text-[13px] font-medium text-[#171918]">{formatNairaWhole(wallet.balance)}</span>
      <ChevronRight className="size-4 shrink-0 text-[#171918]" aria-hidden="true" />
    </Link>
  )
}

function PersonalDetailsSection() {
  const { data: user } = useMe()
  const queryClient = useQueryClient()
  const kycQuery = useQuery({ queryKey: ['kyc-status'], queryFn: getKYCStatus })
  const [firstNameDraft, setFirstNameDraft] = useState<string | null>(null)
  const [lastNameDraft, setLastNameDraft] = useState<string | null>(null)
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const firstName = firstNameDraft ?? user?.first_name ?? ''
  const lastName = lastNameDraft ?? user?.last_name ?? ''
  const phone = phoneDraft ?? user?.phone ?? ''

  const mutation = useMutation({
    mutationFn: updateMe,
    onSuccess: () => {
      setError(null)
      setNotice('Profile saved.')
      queryClient.invalidateQueries({ queryKey: ['me'] })
    },
    onError: (err) => {
      setNotice(null)
      setError(err instanceof ApiError ? err.message : 'Could not update profile.')
    },
  })

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    mutation.mutate({
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      phone: phone.trim() || undefined,
      country: 'NG',
    })
  }

  return (
    <section className="rounded-[22px] border border-[#E4E4E4] bg-[#FAFAFA] p-4 sm:p-5">
      <h2 className="px-1 text-[18px] font-medium text-[#171918]">Personal details</h2>
      <form onSubmit={onSubmit} className="mt-3 rounded-[18px] border border-[#E4E4E4] bg-white p-3.5 sm:p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <DestinationField label="First name" value={firstName} onChange={(event) => setFirstNameDraft(event.target.value)} required className="!mt-1 !h-[48px] !rounded-[10px] !px-3.5 !text-[14px]" />
          <DestinationField label="Last name" value={lastName} onChange={(event) => setLastNameDraft(event.target.value)} required className="!mt-1 !h-[48px] !rounded-[10px] !px-3.5 !text-[14px]" />
          <DestinationField label="Email address" value={user?.email ?? ''} disabled className="!mt-1 !h-[48px] !rounded-[10px] !px-3.5 !text-[14px] disabled:bg-[#FCFCFC] disabled:text-[#6F7890]" />
          <DestinationField label="Phone number" value={phone} onChange={(event) => setPhoneDraft(event.target.value)} placeholder="+234 803 456 7890" className="!mt-1 !h-[48px] !rounded-[10px] !px-3.5 !text-[14px]" />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[12px] text-[#6F7472]">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            KYC: {titleCase(kycQuery.data?.status ?? user?.kyc_status ?? 'not_started')}
          </span>
          <div className="flex items-center gap-3">
            {error && <span role="alert" className="text-[12px] text-[#C94830]">{error}</span>}
            {notice && <span role="status" className="text-[12px] text-[#0F9523]">{notice}</span>}
            <DialogButton type="submit" disabled={mutation.isPending} className="h-9 px-4 text-[13px]">
              {mutation.isPending ? 'Saving…' : 'Save profile'}
            </DialogButton>
          </div>
        </div>
      </form>
    </section>
  )
}

function IncomeSourceSection() {
  const queryClient = useQueryClient()
  const incomeQuery = useQuery({ queryKey: ['income-profile'], queryFn: getIncomeProfile })
  const [employerDraft, setEmployerDraft] = useState<string | null>(null)
  const [amountDraft, setAmountDraft] = useState<string | null>(null)
  const [paydayDraft, setPaydayDraft] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const income = incomeQuery.data?.income_profile
  const employer = employerDraft ?? income?.employer_name ?? ''
  const amount = amountDraft ?? (income?.monthly_amount ? (income.monthly_amount / 100).toLocaleString('en-NG') : '')
  const payday = paydayDraft ?? String(income?.payday ?? 28)

  const mutation = useMutation({
    mutationFn: saveIncomeProfile,
    onSuccess: (data) => {
      queryClient.setQueryData(['income-profile'], data)
      queryClient.invalidateQueries({ queryKey: ['salary-account'] })
      setError(null)
      setNotice('Salary income details saved.')
    },
    onError: (err) => {
      setNotice(null)
      setError(err instanceof ApiError ? err.message : 'Could not save salary income details.')
    },
  })

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const monthlyAmount = parseNairaToKobo(amount)
    const day = Number(payday)
    if (!employer.trim()) {
      setError('Enter your employer.')
      setNotice(null)
      return
    }
    if (!monthlyAmount || monthlyAmount <= 0) {
      setError('Enter a valid monthly salary amount.')
      setNotice(null)
      return
    }
    if (!Number.isInteger(day) || day < 1 || day > 31) {
      setError('Choose a payday between 1 and 31.')
      setNotice(null)
      return
    }
    mutation.mutate({ income_source: 'salary', employer_name: employer.trim(), monthly_amount: monthlyAmount, payday: day })
  }

  return (
    <section className="rounded-[22px] border border-[#E4E4E4] bg-[#FAFAFA] p-4 sm:p-5">
      <h2 className="px-1 text-[18px] font-medium text-[#171918]">Salary Income Source</h2>
      <form onSubmit={onSubmit} className="mt-3 rounded-[18px] border border-[#E4E4E4] bg-white p-3.5 sm:p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <DestinationField label="Employer" value={employer} onChange={(event) => setEmployerDraft(event.target.value)} placeholder="Employer name" className="!mt-1 !h-[48px] !rounded-[10px] !px-3.5 !text-[14px] sm:col-span-2" />
          <label className="block">
            <span className="text-[14px] font-medium text-[#344054]">Monthly Salary Amount</span>
            <span className="mt-1 flex h-[48px] overflow-hidden rounded-[10px] border border-[#D0D5DD] focus-within:border-[#33A7F5] focus-within:ring-2 focus-within:ring-[#33A7F5]/15">
              <span className="grid place-items-center border-r border-[#D0D5DD] px-3 text-[13px] text-[#555653]">NGN</span>
              <input aria-label="Monthly Salary Amount" value={amount} onChange={(event) => setAmountDraft(event.target.value)} inputMode="decimal" placeholder="850,000" className="min-w-0 flex-1 px-3.5 text-[14px] text-[#171918] outline-none placeholder:text-[#A0A5A3]" />
            </span>
          </label>
          <label className="block">
            <span className="text-[14px] font-medium text-[#344054]">Expected Payday Day of Month</span>
            <select aria-label="Expected Payday Day of Month" value={payday} onChange={(event) => setPaydayDraft(event.target.value)} className="mt-1 h-[48px] w-full rounded-[10px] border border-[#D0D5DD] bg-white px-3.5 text-[14px] text-[#6F7890] outline-none focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15">
              {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => (
                <option key={day} value={day}>{ordinal(day)}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
          {error && <span role="alert" className="mr-auto text-[12px] text-[#C94830]">{error}</span>}
          {notice && <span role="status" className="mr-auto text-[12px] text-[#0F9523]">{notice}</span>}
          <DialogButton type="submit" disabled={mutation.isPending} className="h-9 px-4 text-[13px]">
            {mutation.isPending ? 'Saving…' : 'Save salary details'}
          </DialogButton>
        </div>
      </form>
    </section>
  )
}

function ordinal(day: number) {
  const suffix = day % 100 >= 11 && day % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[day % 10] ?? 'th'
  return `${day}${suffix}`
}

function SecuritySection() {
  const [dialogOpen, setDialogOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: changePassword,
    onSuccess: () => {
      setError(null)
      setNotice('Password updated.')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setDialogOpen(false)
    },
    onError: (err) => {
      setNotice(null)
      setError(err instanceof ApiError ? err.message : 'Could not update password.')
    },
  })

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.')
      return
    }
    mutation.mutate({ current_password: currentPassword, new_password: newPassword })
  }

  return (
    <section className="rounded-[22px] border border-[#E4E4E4] bg-[#FAFAFA] p-4 sm:p-5">
      <h2 className="px-1 text-[18px] font-medium text-[#171918]">Security</h2>
      <div className="mt-3 flex items-center justify-between gap-4 rounded-[18px] border border-[#E4E4E4] bg-white p-4">
        <div>
          <p className="text-[14px] font-medium text-[#171918]">Password</p>
          <p className="mt-1 text-[12px] text-[#8A8D8C]">Keep your account secure with a strong password.</p>
          {notice && <p role="status" className="mt-1 text-[12px] text-[#0F9523]">{notice}</p>}
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null)
            setDialogOpen(true)
          }}
          className="h-10 shrink-0 rounded-[10px] border border-[#33A7F5] px-4 text-[13px] font-medium text-[#33A7F5] hover:bg-[#EAF6FF]"
        >
          Change password
        </button>
      </div>

      <DestinationDialog open={dialogOpen} onClose={() => setDialogOpen(false)} title="Change password">
        <form onSubmit={onSubmit} className="space-y-4">
          <p className="text-[13px] text-[#6F7472]">Use at least 8 characters with letters and numbers.</p>
          <DestinationField label="Current password" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required autoComplete="current-password" />
          <DestinationField label="New password" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required autoComplete="new-password" />
          <DestinationField label="Confirm new password" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required autoComplete="new-password" />
          {error && <p role="alert" className="text-[13px] text-[#E65D48]">{error}</p>}
          <div className="flex justify-end pt-1">
            <DialogButton type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Updating…' : 'Update password'}
            </DialogButton>
          </div>
        </form>
      </DestinationDialog>
    </section>
  )
}

function NotificationsSection() {
  const queryClient = useQueryClient()
  const [channel, setChannel] = useState<'push' | 'sms' | 'email'>('push')
  const prefsQuery = useQuery({
    queryKey: ['notification-preferences'],
    queryFn: getNotificationPreferences,
  })
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: updateNotificationPreferences,
    onSuccess: (data) => {
      queryClient.setQueryData(['notification-preferences'], data)
      setError(null)
      setNotice('Preferences saved.')
      setTimeout(() => setNotice(null), 2000)
    },
    onError: (err) => {
      setNotice(null)
      setError(err instanceof ApiError ? err.message : 'Could not save notification preference.')
    },
  })

  const prefs = prefsQuery.data?.preferences

  const items: { key: keyof NotificationPreferences; label: string; description: string }[] = channel === 'push'
    ? [{ key: 'in_app_enabled', label: 'In-app notifications', description: 'Show account and payment updates in the PaySplit bell menu.' }]
    : channel === 'email'
      ? [
          { key: 'email_kyc', label: 'Identity verification updates', description: 'When your verification is approved or needs action.' },
          { key: 'email_salary_received', label: 'Salary received', description: 'When salary lands in your account.' },
          { key: 'email_receipt', label: 'Disbursement receipts', description: 'When beneficiary payouts succeed.' },
          { key: 'email_transfer_failed', label: 'Failed or reversed transfers', description: 'If a payout fails and returns to your salary account.' },
          { key: 'email_monthly_summary', label: 'Monthly summary', description: 'A monthly overview of salary and allocations.' },
        ]
      : []

  return (
    <section className="rounded-[22px] border border-[#E4E4E4] bg-[#FAFAFA] p-4 sm:p-5">
      <h2 className="px-1 text-[18px] font-medium text-[#171918]">Notifications</h2>
      <div className="mt-3 rounded-[18px] border border-[#E4E4E4] bg-white p-3.5 sm:p-4">
        <div role="tablist" aria-label="Notification channel" className="inline-flex max-w-full flex-wrap gap-1 rounded-[12px] bg-[#F7F7F7] p-1">
          <button type="button" role="tab" aria-selected={channel === 'push'} onClick={() => setChannel('push')} className={cn('rounded-[9px] px-3 py-2 text-[12px] transition-colors', channel === 'push' ? 'bg-[#EAF6FF] font-medium text-[#33A7F5]' : 'text-[#8A8D8C] hover:text-[#171918]')}>Push Notifications</button>
          <button type="button" role="tab" aria-selected={channel === 'sms'} onClick={() => setChannel('sms')} className={cn('rounded-[9px] px-3 py-2 text-[12px] transition-colors', channel === 'sms' ? 'bg-[#EAF6FF] font-medium text-[#33A7F5]' : 'text-[#8A8D8C] hover:text-[#171918]')}>SMS Alerts</button>
          <button type="button" role="tab" aria-selected={channel === 'email'} onClick={() => setChannel('email')} className={cn('rounded-[9px] px-3 py-2 text-[12px] transition-colors', channel === 'email' ? 'bg-[#EAF6FF] font-medium text-[#33A7F5]' : 'text-[#8A8D8C] hover:text-[#171918]')}>Email Notifications</button>
        </div>

        {prefsQuery.isLoading ? (
          <p className="mt-4 text-[13px] text-[#6F7472]">Loading preferences…</p>
        ) : prefsQuery.isError || !prefs ? (
          <p role="alert" className="mt-4 text-[13px] text-[#E65D48]">Could not load notification preferences.</p>
        ) : channel === 'sms' ? (
          <p className="mt-4 rounded-[10px] bg-[#F8F9FA] px-3 py-3 text-[13px] text-[#6F7472]">
            SMS alerts are not available yet. You can manage push and email notifications here.
          </p>
        ) : (
          <div className="mt-2 divide-y divide-[#ECEEF2]">
            {items.map((item) => {
              const checked = prefs[item.key]
              return (
                <div key={item.key} className="flex items-center justify-between gap-4 py-3">
                  <div>
                    <p className="text-[14px] text-[#171918]">{item.label}</p>
                    <p className="text-[12px] text-[#8A8D8C]">{item.description}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    aria-label={`Enable ${item.label}`}
                    disabled={mutation.isPending}
                    onClick={() => mutation.mutate({ [item.key]: !checked })}
                    className={cn('relative h-[22px] w-[42px] shrink-0 rounded-full transition-colors disabled:opacity-60', checked ? 'bg-[#33A7F5]' : 'bg-[#E6E6E6]')}
                  >
                    <span className={cn('absolute top-[3px] size-4 rounded-full bg-white shadow-sm transition-transform', checked ? 'translate-x-[23px]' : 'translate-x-[3px]')} />
                  </button>
                </div>
              )
            })}
          </div>
        )}
        {(error || notice) && <p role={error ? 'alert' : 'status'} className={cn('mt-2 text-[12px]', error ? 'text-[#C94830]' : 'text-[#0F9523]')}>{error ?? notice}</p>}
      </div>
    </section>
  )
}

function DataAndClosureSection() {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const closeMutation = useMutation({
    mutationFn: closeAccount,
    onSuccess: () => {
      queryClient.clear()
      navigate('/', { replace: true })
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : 'Could not close account.')
    },
  })

  return (
    <section className="rounded-[22px] border border-[#E4E4E4] bg-[#FAFAFA] p-4 sm:p-5">
      <h2 className="px-1 text-[18px] font-medium text-[#171918]">Data &amp; Privacy</h2>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div className="rounded-[18px] border border-[#E4E4E4] bg-white p-4">
          <h3 className="text-[14px] font-medium text-[#171918]">Export your data</h3>
          <p className="mt-1 text-[12px] text-[#6F7472]">
            Download an archive of your profile, income settings, destinations and transaction history.
          </p>
          <div className="mt-4">
            <a
              href={exportDataUrl()}
              download="paysplit-export.json"
              className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-[#D0D5DD] bg-white px-3 text-[12px] font-medium text-[#344054] hover:bg-[#F9FAFB]"
            >
              <Download className="size-4" aria-hidden="true" />
              Download JSON export
            </a>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#F7D7D2] bg-[#FFF9F8] p-4">
          <h3 className="text-[14px] font-medium text-[#171918]">Close account</h3>
          <p className="mt-1 text-[12px] text-[#555653]">
            Closing your account revokes all sessions. Required financial and audit records are retained for compliance.
          </p>
          <div className="mt-4">
            <DialogButton
              type="button"
              className="h-9 bg-[#C94830] px-3 text-[12px] text-white hover:bg-[#B23B25]"
              onClick={() => setConfirmOpen(true)}
            >
              <Trash2 className="mr-1.5 inline size-4" aria-hidden="true" />
              Close account
            </DialogButton>
          </div>
        </div>
      </div>

      <DestinationDialog open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Close your PaySplit account?">
        <p className="text-[14px] text-[#555653]">
          Type <span className="font-semibold text-[#171918]">CLOSE</span> to confirm. You will be signed out
          immediately, while ledger history remains preserved.
        </p>
        <div className="mt-4">
          <DestinationField
            label="Confirmation"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="CLOSE"
          />
        </div>
        {error && <p className="mt-3 text-[13px] text-[#E65D48]">{error}</p>}
        <div className="mt-5 flex justify-end gap-2.5">
          <DialogButton type="button" variant="secondary" onClick={() => setConfirmOpen(false)}>
            Cancel
          </DialogButton>
          <DialogButton
            type="button"
            className="bg-[#C94830] text-white hover:bg-[#B23B25]"
            disabled={confirmText.trim().toUpperCase() !== 'CLOSE' || closeMutation.isPending}
            onClick={() => closeMutation.mutate()}
          >
            {closeMutation.isPending ? 'Closing…' : 'Confirm closure'}
          </DialogButton>
        </div>
      </DestinationDialog>
    </section>
  )
}
