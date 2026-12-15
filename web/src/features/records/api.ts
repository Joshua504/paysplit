import { apiFetch } from '@/lib/api'
import type { SplitRun } from '@/features/destinations/api'

export type TransactionDirection = 'in' | 'out' | 'internal'

export type Transaction = {
  id: string
  reference: string
  type: string
  direction: TransactionDirection
  amount: number
  label: string
  description: string
  created_at: string
  destination_name: string
  destination_type: string
  category: string
  transfer_status: string
  transfer_reference: string
  sender_name: string
  account_name: string
}

export type TransactionEntry = {
  amount: number
  account_name: string
  account_type: string
}

export type CashFlowDay = {
  date: string
  in: number
  out: number
}

export type Dashboard = {
  salary_balance: number
  wallet_total: number
  pending_total: number
  total_received: number
  total_allocated: number
  total_paid_out: number
  unallocated: number
  next_salary_date: string | null
  recent_runs: SplitRun[]
  recent_transactions: Transaction[]
  cash_flow: CashFlowDay[]
}

export function getDashboard() {
  return apiFetch<{ dashboard: Dashboard }>('/dashboard')
}

export function listTransactions(params: {
  type?: string
  direction?: string
  destination_type?: 'wallet' | 'beneficiary'
  q?: string
  from?: string
  to?: string
  limit?: number
  offset?: number
}) {
  const search = new URLSearchParams()
  if (params.type) search.set('type', params.type)
  if (params.direction) search.set('direction', params.direction)
  if (params.destination_type) search.set('destination_type', params.destination_type)
  if (params.q) search.set('q', params.q)
  if (params.from) search.set('from', params.from)
  if (params.to) search.set('to', params.to)
  if (params.limit) search.set('limit', String(params.limit))
  if (params.offset) search.set('offset', String(params.offset))
  const query = search.toString()
  return apiFetch<{ transactions: Transaction[]; total: number; limit: number; offset: number }>(
    `/transactions${query ? `?${query}` : ''}`,
  )
}

export function getTransaction(id: string) {
  return apiFetch<{ transaction: Transaction; entries: TransactionEntry[] }>(`/transactions/${id}`)
}

export function receiptUrl(id: string) {
  return `/api/v1/transactions/${id}/receipt`
}

export function statementUrl(format: 'csv' | 'pdf') {
  return `/api/v1/statements?format=${format}`
}
