import { apiFetch } from '@/lib/api'

export type NotificationItem = {
  id: string
  type: string
  title: string
  body: string
  metadata: Record<string, unknown>
  read_at: string | null
  created_at: string
}

export type NotificationPreferences = {
  email_kyc: boolean
  email_salary_received: boolean
  email_receipt: boolean
  email_transfer_failed: boolean
  email_monthly_summary: boolean
  in_app_enabled: boolean
}

export function listNotifications() {
  return apiFetch<{ notifications: NotificationItem[] }>('/notifications')
}

export function markNotificationRead(id: string) {
  return apiFetch<void>(`/notifications/${id}/read`, { method: 'POST' })
}

export function markAllNotificationsRead() {
  return apiFetch<void>('/notifications/read-all', { method: 'POST' })
}

export function getNotificationPreferences() {
  return apiFetch<{ preferences: NotificationPreferences }>('/preferences')
}

export function updateNotificationPreferences(input: Partial<NotificationPreferences>) {
  return apiFetch<{ preferences: NotificationPreferences }>('/preferences', {
    method: 'PATCH',
    body: input,
  })
}

export function changePassword(input: { current_password: string; new_password: string }) {
  return apiFetch<void>('/me/password', { method: 'POST', body: input })
}

export function exportDataUrl() {
  return '/api/v1/export'
}

export function closeAccount() {
  return apiFetch<void>('/me', { method: 'DELETE' })
}
