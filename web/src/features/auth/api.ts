import { apiFetch } from '@/lib/api'

export type KYCStatusName =
  | 'not_started'
  | 'in_progress'
  | 'pending_review'
  | 'action_required'
  | 'approved'
  | 'rejected'
  | 'reverification_required'

export type User = {
  id: string
  first_name: string
  last_name: string
  email: string
  phone: string | null
  country: string
  kyc_status: KYCStatusName
  email_verified: boolean
  created_at: string
  email_verified_at?: string
}

export type KYCStatus = {
  status: KYCStatusName
  method?: string
  liveness_status?: 'not_started' | 'pending' | 'passed' | 'failed'
  next_step: 'profile' | 'identity' | 'liveness' | 'review' | 'complete'
  phone_required: boolean
  failure_reason?: string
  submitted_at?: string
  decided_at?: string
}

export type RegisterInput = {
  first_name: string
  last_name: string
  email: string
  password: string
  password_confirmation: string
}

export type LoginInput = { email: string; password: string }

export function registerAccount(input: RegisterInput) {
  return apiFetch<{ email: string; message: string }>('/auth/register', {
    method: 'POST',
    body: input,
  })
}

export function verifyEmail(input: { email: string; code: string }) {
  return apiFetch<{ user: User }>('/auth/verify-email', { method: 'POST', body: input })
}

export function resendVerification(email: string) {
  return apiFetch<{ message: string }>('/auth/resend', { method: 'POST', body: { email } })
}

export function login(input: LoginInput) {
  return apiFetch<{ user: User }>('/auth/login', { method: 'POST', body: input })
}

export function logout() {
  return apiFetch<void>('/auth/logout', { method: 'POST' })
}

export function forgotPassword(email: string) {
  return apiFetch<{ message: string }>('/auth/forgot-password', {
    method: 'POST',
    body: { email },
  })
}

export function resetPassword(input: {
  token: string
  password: string
  password_confirmation: string
}) {
  return apiFetch<void>('/auth/reset-password', { method: 'POST', body: input })
}

export function getMe() {
  return apiFetch<{ user: User }>('/me')
}

export function updateMe(input: {
  first_name?: string
  last_name?: string
  phone?: string
  country?: string
}) {
  return apiFetch<{ user: User }>('/me', { method: 'PATCH', body: input })
}

export function getKYCStatus() {
  return apiFetch<KYCStatus>('/kyc/status')
}

export function submitIdentity(input: { method: 'bvn' | 'nin'; identifier: string }) {
  return apiFetch<{ status: string; next_step: string; method: string; masked: string; message: string }>(
    '/kyc/identity',
    { method: 'POST', body: input },
  )
}

export function submitLiveness(imageBase64: string) {
  return apiFetch<{
    status: KYCStatusName
    liveness_status: string
    message: string
    next_step: string
  }>('/kyc/liveness', {
    method: 'POST',
    body: { image_base64: imageBase64 },
  })
}
