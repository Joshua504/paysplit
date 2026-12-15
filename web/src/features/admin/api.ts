import { apiFetch } from '@/lib/api'
import type { getSalaryAccount, Rule, SplitRun, Wallet } from '@/features/destinations/api'
import type { User } from '@/features/auth/api'

type SalaryAccount = NonNullable<Awaited<ReturnType<typeof getSalaryAccount>>['salary_account']>

export type Admin = {
  id: string
  name: string
  email: string
  created_at: string
  last_login_at?: string
}

export type AdminStats = {
  users: number
  approved_users: number
  unverified_users: number
  salaries: number
  salary_volume: number
  salary_recipients: number
  split_runs: number
  successful_transfers: number
  wallets: number
  beneficiaries: number
}

export type AdminUserRow = {
  id: string
  name: string
  email: string
  country: string
  kyc_status: string
  status: string
  has_salary_account: boolean
  salary_account_bank: string
  salary_account_number: string
  salary_day: number | null
  created_at: string
  wallets: number
  beneficiaries: number
  salary_volume: number
  last_salary_amount: number
  last_salary_paid_at: string | null
}

export type AdminUserDetail = {
  user: User
  kyc: {
    method: string
    status: string
    liveness_status: string
    identifier_masked: string
    failure_reason?: string
    submitted_at?: string
    decided_at?: string
  } | null
  salary_account: SalaryAccount | null
  income_profile: {
    income_source: 'salary' | 'business'
    employer_name: string | null
    business_type: string | null
    business_category: string | null
    monthly_amount: number
    payday: number | null
    updated_at: string
  } | null
  wallets: Wallet[]
  beneficiaries: {
    id: string
    name: string
    category: string
    bank_name: string
    account_number: string
    account_name: string
    created_at: string
  }[]
  rules: Rule[]
  split_runs: SplitRun[]
  monthly_rule_allocations: Record<string, number>
}

export type AdminSalaryRow = {
  id: string
  user_id: string
  email: string
  name: string
  amount: number
  paid_at: string
  provider_reference: string
  run_id: string
  run_status: string
  allocated_total: number
}

export type AdminPayinRow = {
  id: string
  user_id: string
  email: string
  name: string
  amount: number
  status: string
  provider_reference: string
  result?: Record<string, unknown>
  created_at: string
  completed_at?: string
  error: string
}

export type AdminAuditRow = {
  id: string
  actor_type: string
  actor_id: string
  action: string
  target_type: string
  target_id: string
  metadata: Record<string, unknown> | null
  ip: string
  request_id: string
  created_at: string
}

export function adminLogin(input: { email: string; password: string }) {
  return apiFetch<{ admin: Admin }>('/admin/login', { method: 'POST', body: input })
}

export function adminLogout() {
  return apiFetch<void>('/admin/logout', { method: 'POST' })
}

export function adminForgotPassword(email: string) {
  return apiFetch<{ message: string }>('/admin/forgot-password', { method: 'POST', body: { email } })
}

export function adminResetPassword(input: {
  token: string
  password: string
  password_confirmation: string
}) {
  return apiFetch<void>('/admin/reset-password', { method: 'POST', body: input })
}

export function getAdminMe() {
  return apiFetch<{ admin: Admin }>('/admin/me')
}

export function updateAdminProfile(input: {
  name?: string
  current_password?: string
  new_password?: string
}) {
  return apiFetch<{ admin: Admin }>('/admin/me', { method: 'PATCH', body: input })
}

export function getAdminStats() {
  return apiFetch<{ stats: AdminStats }>('/admin/stats')
}

export function listAdminUsers(params: { q?: string; kyc_status?: string; limit?: number; offset?: number } = {}) {
  const qs = new URLSearchParams()
  if (params.q) qs.set('q', params.q)
  if (params.kyc_status) qs.set('kyc_status', params.kyc_status)
  if (params.limit) qs.set('limit', String(params.limit))
  if (params.offset) qs.set('offset', String(params.offset))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiFetch<{ users: AdminUserRow[]; total: number; limit: number; offset: number }>(`/admin/users${suffix}`)
}

export function getAdminUser(id: string) {
  return apiFetch<AdminUserDetail>(`/admin/users/${id}`)
}

export function listAdminSalaries(params: { q?: string; status?: string } = {}) {
  const qs = new URLSearchParams()
  if (params.q) qs.set('q', params.q)
  if (params.status) qs.set('status', params.status)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiFetch<{ salaries: AdminSalaryRow[] }>(`/admin/salaries${suffix}`)
}

export function getAdminRun(id: string) {
  return apiFetch<{ user_id: string; user_email: string; user_name: string; split_run: SplitRun }>(`/admin/runs/${id}`)
}

export function listAdminPayins() {
  return apiFetch<{ payins: AdminPayinRow[] }>('/admin/payins')
}

export function getAdminPayin(id: string) {
  return apiFetch<{ payin: AdminPayinRow; split_run: SplitRun | null }>(`/admin/payins/${id}`)
}

export function createAdminPayin(input: { user_id: string; amount: number; narration?: string }) {
  return apiFetch<{
    payin: {
      id: string
      user_id: string
      user_email: string
      user_name: string
      amount: number
      status: string
      result: Record<string, unknown>
    }
  }>('/admin/payins', { method: 'POST', body: input })
}

export function listAdminAudit(params: { q?: string; actor_type?: string } = {}) {
  const qs = new URLSearchParams()
  if (params.q) qs.set('q', params.q)
  if (params.actor_type) qs.set('actor_type', params.actor_type)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiFetch<{ audit: AdminAuditRow[] }>(`/admin/audit${suffix}`)
}
