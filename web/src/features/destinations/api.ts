import { apiFetch } from '@/lib/api'

export type Accent = 'green' | 'orange' | 'purple' | 'blue' | 'gold' | 'red'

export type Wallet = {
  id: string
  name: string
  category: string
  target_amount: number | null
  description: string | null
  accent_color: Accent
  balance: number
  total_allocated: number
  total_moved_back: number
  linked_rule?: {
    id: string
    name: string
    method: string
    value: number
    status: string
  }
  created_at: string
  updated_at: string
}

export type Beneficiary = {
  id: string
  name: string
  category: string
  bank_code: string
  bank_name: string
  account_number: string
  account_name: string
  narration: string
  created_at: string
  updated_at: string
}

export type Bank = { code: string; name: string }

export type WalletActivity = {
  id: string
  reference: string
  type: string
  description: string
  amount: number
  created_at: string
}

export function listWallets() {
  return apiFetch<{ wallets: Wallet[] }>('/wallets')
}

export function getWallet(id: string) {
  return apiFetch<{ wallet: Wallet }>(`/wallets/${id}`)
}

export function createWallet(input: {
  name: string
  category: string
  target_amount: number | null
  description?: string | null
  accent_color: Accent
}) {
  return apiFetch<{ wallet: Wallet }>('/wallets', { method: 'POST', body: input })
}

export function updateWallet(
  id: string,
  input: {
    name?: string
    category?: string
    target_amount?: number | null
    clear_target?: boolean
    description?: string | null
    accent_color?: Accent
  },
) {
  return apiFetch<{ wallet: Wallet }>(`/wallets/${id}`, { method: 'PATCH', body: input })
}

export function deleteWallet(id: string) {
  return apiFetch<void>(`/wallets/${id}`, { method: 'DELETE' })
}

export function walletActivity(id: string) {
  return apiFetch<{ activity: WalletActivity[] }>(`/wallets/${id}/activity`)
}

export function moveWalletToSalary(id: string, amount: number, idempotencyKey: string) {
  return apiFetch<{ wallet_balance: number; salary_balance: number; moved: number }>(
    `/wallets/${id}/move`,
    { method: 'POST', body: { amount }, idempotencyKey },
  )
}

export function listBeneficiaries() {
  return apiFetch<{ beneficiaries: Beneficiary[] }>('/beneficiaries')
}

export function getBeneficiary(id: string) {
  return apiFetch<{ beneficiary: Beneficiary }>(`/beneficiaries/${id}`)
}

export function createBeneficiary(input: {
  name: string
  category: string
  bank_code: string
  bank_name: string
  account_number: string
  account_name: string
  narration?: string
}) {
  return apiFetch<{ beneficiary: Beneficiary }>('/beneficiaries', { method: 'POST', body: input })
}

export function updateBeneficiary(
  id: string,
  input: { name?: string; category?: string; bank_name?: string; account_name?: string; narration?: string },
) {
  return apiFetch<{ beneficiary: Beneficiary }>(`/beneficiaries/${id}`, { method: 'PATCH', body: input })
}

export function deleteBeneficiary(id: string) {
  return apiFetch<void>(`/beneficiaries/${id}`, { method: 'DELETE' })
}

export function lookupAccount(bankCode: string, accountNumber: string) {
  return apiFetch<{ account_number: string; account_name: string; bank_code: string; bank_name: string }>(
    '/beneficiaries/lookup',
    { method: 'POST', body: { bank_code: bankCode, account_number: accountNumber } },
  )
}

export function listBanks() {
  return apiFetch<{ banks: Bank[] }>('/banks')
}

export function getSalaryAccount() {
  return apiFetch<{
    salary_account: {
      id: string
      account_number: string
      bank_name: string
      account_name: string
      status: string
      salary_day: number | null
    } | null
    provisioning_required?: boolean
  }>('/salary-account')
}


export type Rule = {
  id: string
  name: string
  destination_type: 'wallet' | 'beneficiary'
  wallet_id: string | null
  beneficiary_id: string | null
  destination_name: string
  method: 'fixed' | 'percentage'
  value: number
  priority: number
  status: 'draft' | 'active' | 'paused'
  activated_at: string | null
  created_at: string
  updated_at: string
}

export function listRules() {
  return apiFetch<{ rules: Rule[] }>('/rules')
}

export type IncomeProfile = {
  income_source: 'salary' | 'business'
  employer_name: string | null
  business_type: string | null
  business_category: string | null
  monthly_amount: number
  payday: number | null
  updated_at: string
}

export function getIncomeProfile() {
  return apiFetch<{ income_profile: IncomeProfile | null }>('/income-profile')
}

export function saveIncomeProfile(input: {
  income_source: 'salary' | 'business'
  employer_name?: string | null
  business_type?: string | null
  business_category?: string | null
  monthly_amount: number
  payday?: number | null
}) {
  return apiFetch<{ income_profile: IncomeProfile }>('/income-profile', { method: 'PUT', body: input })
}

export function provisionSalaryAccount(input: { bvn?: string; nin?: string }) {
  return apiFetch<{ salary_account: NonNullable<Awaited<ReturnType<typeof getSalaryAccount>>['salary_account']> }>(
    '/salary-account',
    { method: 'POST', body: input },
  )
}

export function updateSalaryDay(salaryDay: number) {
  return apiFetch<{ salary_account: NonNullable<Awaited<ReturnType<typeof getSalaryAccount>>['salary_account']> }>(
    '/salary-account/salary-day',
    { method: 'PATCH', body: { salary_day: salaryDay } },
  )
}

export function createRule(input: {
  name: string
  destination_type: 'wallet' | 'beneficiary'
  wallet_id?: string | null
  beneficiary_id?: string | null
  method: 'fixed' | 'percentage'
  value: number
  priority: number
}) {
  return apiFetch<{ rule: Rule }>('/rules', { method: 'POST', body: input })
}

export function activateRule(id: string) {
  return apiFetch<{ rule: Rule }>(`/rules/${id}/activate`, { method: 'POST' })
}

export function updateRule(
  id: string,
  input: { name?: string; method?: 'fixed' | 'percentage'; value?: number; priority?: number },
) {
  return apiFetch<{ rule: Rule }>(`/rules/${id}`, { method: 'PATCH', body: input })
}

export function pauseRule(id: string) {
  return apiFetch<{ rule: Rule }>(`/rules/${id}/pause`, { method: 'POST' })
}

export function deleteRule(id: string) {
  return apiFetch<void>(`/rules/${id}`, { method: 'DELETE' })
}

export type SalaryPayment = {
  id: string
  provider_reference: string
  amount: number
  paid_at: string
  sender_name: string | null
  sender_bank: string | null
  narration: string | null
  account_number: string | null
  created_at: string
  run: {
    id: string
    status: 'pending' | 'successful' | 'partially_completed' | 'failed'
    requested_total: number
    allocated_total: number
    completed_at: string | null
  } | null
}

export type Transfer = {
  id: string
  reference: string
  status: 'queued' | 'processing' | 'successful' | 'failed' | 'reversed'
  provider_reference: string | null
  amount: number
  bank_code: string
  account_number: string
  account_name: string
  narration: string | null
  attempts: number
  last_error: string | null
  completed_at: string | null
}

export type RunItem = {
  id: string
  rule_id: string | null
  destination_type: 'wallet' | 'beneficiary'
  wallet_id: string | null
  beneficiary_id: string | null
  destination_name: string
  method: 'fixed' | 'percentage'
  value: number
  priority: number
  requested_amount: number
  actual_amount: number
  status: 'pending' | 'succeeded' | 'skipped' | 'failed'
  reason: string | null
  transfer: Transfer | null
}

export type SplitRun = {
  id: string
  salary_payment: SalaryPayment
  trigger: 'automatic' | 'manual'
  status: 'pending' | 'successful' | 'partially_completed' | 'failed'
  requested_total: number
  allocated_total: number
  created_at: string
  completed_at: string | null
  items: RunItem[]
  counts: Record<string, number>
}

export type RunPreview = {
  salary_payment_id: string
  amount: number
  paid_at: string
  provider_reference: string
  run: SplitRun | null
  items: {
    rule_id: string
    destination_type: 'wallet' | 'beneficiary'
    destination_name: string
    method: 'fixed' | 'percentage'
    value: number
    priority: number
    requested: number
    allocated: number
    status: 'succeeded' | 'skipped'
    reason: string
  }[]
  allocated: number
  remaining: number
}

export function listSalaryPayments() {
  return apiFetch<{ salary_payments: SalaryPayment[] }>('/salary-payments')
}

export function listSplitRuns() {
  return apiFetch<{ split_runs: SplitRun[] }>('/split-runs')
}

export function getSplitRun(id: string) {
  return apiFetch<{ split_run: SplitRun }>(`/split-runs/${id}`)
}

export function previewSplitRun(salaryPaymentId: string) {
  return apiFetch<RunPreview>(`/split-runs/preview?salary_payment_id=${encodeURIComponent(salaryPaymentId)}`)
}

export function createSplitRun(salaryPaymentId: string) {
  return apiFetch<{ split_run: SplitRun }>('/split-runs', {
    method: 'POST',
    body: { salary_payment_id: salaryPaymentId },
    idempotencyKey: `run-${salaryPaymentId}`,
  })
}

export function authorizeTransfer(id: string, otp: string) {
  return apiFetch<{ split_run: SplitRun }>(`/transfers/${id}/authorize`, {
    method: 'POST',
    body: { otp },
  })
}

export function resendTransferOtp(id: string) {
  return apiFetch<{ resent: boolean }>(`/transfers/${id}/resend-otp`, { method: 'POST' })
}

export function retryTransfer(id: string) {
  return apiFetch<{ split_run: SplitRun }>(`/transfers/${id}/retry`, { method: 'POST' })
}
