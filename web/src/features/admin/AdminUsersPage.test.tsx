import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminUserDetailPage, AdminUsersPage } from './AdminPages'
import { getAdminStats, getAdminUser, listAdminUsers } from './api'

vi.mock('./api', () => ({
  createAdminPayin: vi.fn(),
  getAdminPayin: vi.fn(),
  getAdminRun: vi.fn(),
  getAdminStats: vi.fn(),
  getAdminUser: vi.fn(),
  listAdminAudit: vi.fn(),
  listAdminPayins: vi.fn(),
  listAdminSalaries: vi.fn(),
  listAdminUsers: vi.fn(),
  updateAdminProfile: vi.fn(),
}))

const userRow = {
  id: 'user-1',
  name: 'Samuel Osie',
  email: 'samuelosie@company.com',
  country: 'NG',
  kyc_status: 'approved',
  status: 'active',
  has_salary_account: true,
  salary_account_bank: 'Providus Bank',
  salary_account_number: '******6373',
  salary_day: 25,
  created_at: '2025-11-21T12:00:00.000Z',
  wallets: 1,
  beneficiaries: 1,
  salary_volume: 285_000_000,
  last_salary_amount: 25_000_000,
  last_salary_paid_at: '2025-11-25T12:00:00.000Z',
}

const userDetail = {
  user: {
    id: 'user-1',
    first_name: 'Samuel',
    last_name: 'Osie',
    email: 'samuelosie@company.com',
    phone: '+2348030001928',
    country: 'NG',
    kyc_status: 'approved' as const,
    email_verified: true,
    created_at: '2025-11-21T12:00:00.000Z',
  },
  kyc: {
    method: 'bvn',
    status: 'approved',
    liveness_status: 'passed',
    identifier_masked: '******4821',
    submitted_at: '2025-11-21T12:00:00.000Z',
    decided_at: '2025-11-22T12:00:00.000Z',
  },
  salary_account: {
    id: 'account-1',
    account_reference: 'ref-1',
    account_number: '1029384756',
    bank_name: 'Providus Bank / PaySplit',
    bank_code: '999992',
    account_name: 'Samuel Osie',
    status: 'active',
    salary_day: 25,
    created_at: '2025-11-21T12:00:00.000Z',
    updated_at: '2025-11-21T12:00:00.000Z',
  },
  income_profile: {
    income_source: 'salary' as const,
    employer_name: 'Creative Labs',
    business_type: null,
    business_category: null,
    monthly_amount: 25_000_000,
    payday: 25,
    updated_at: '2025-11-21T12:00:00.000Z',
  },
  wallets: [{
    id: 'wallet-1',
    name: 'Emergency Fund',
    category: 'Emergency',
    target_amount: 150_000_000,
    description: null,
    accent_color: 'orange' as const,
    balance: 75_000_000,
    total_allocated: 90_000_000,
    total_moved_back: 15_000_000,
    created_at: '2025-11-21T12:00:00.000Z',
    updated_at: '2025-11-21T12:00:00.000Z',
  }],
  beneficiaries: [{
    id: 'beneficiary-1',
    name: 'Funke Adebayo',
    category: 'Food & Drinks',
    bank_name: 'Zenith Bank PLC',
    account_number: '*****4857',
    account_name: 'Funke Adebayo',
    created_at: '2025-11-21T12:00:00.000Z',
  }],
  rules: [{
    id: 'rule-1',
    name: 'Emergency Fund',
    destination_type: 'wallet' as const,
    wallet_id: 'wallet-1',
    beneficiary_id: null,
    destination_name: 'Emergency Fund',
    method: 'percentage' as const,
    value: 1000,
    priority: 1,
    status: 'active' as const,
    activated_at: '2025-11-21T12:00:00.000Z',
    created_at: '2025-11-21T12:00:00.000Z',
    updated_at: '2025-11-21T12:00:00.000Z',
  }],
  monthly_rule_allocations: { 'rule-1': 2_500_000 },
  split_runs: [{
    id: 'run-1',
    salary_payment: {
      id: 'payment-1',
      provider_reference: 'PAY-20251125-001',
      amount: 25_000_000,
      paid_at: '2025-11-25T12:00:00.000Z',
      sender_name: 'Creative Labs',
      sender_bank: null,
      narration: null,
      account_number: null,
      created_at: '2025-11-25T12:00:00.000Z',
      run: null,
    },
    trigger: 'automatic' as const,
    status: 'successful' as const,
    requested_total: 2_500_000,
    allocated_total: 2_500_000,
    created_at: '2025-11-25T12:00:00.000Z',
    completed_at: '2025-11-25T12:01:00.000Z',
    items: [{
      id: 'run-item-1',
      rule_id: 'rule-1',
      destination_type: 'wallet' as const,
      wallet_id: 'wallet-1',
      beneficiary_id: null,
      destination_name: 'Emergency Fund',
      method: 'percentage' as const,
      value: 1000,
      priority: 1,
      requested_amount: 2_500_000,
      actual_amount: 2_500_000,
      status: 'succeeded' as const,
      reason: null,
      transfer: null,
    }],
    counts: { succeeded: 1 },
  }],
}

function renderPage(path = '/admin/users') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/admin/users" element={<AdminUsersPage />} />
          <Route path="/admin/users/:id" element={<AdminUserDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.mocked(getAdminStats).mockResolvedValue({
    stats: {
      users: 25,
      approved_users: 18,
      unverified_users: 7,
      salaries: 20,
      salary_volume: 1_000_000_000,
      salary_recipients: 18,
      split_runs: 20,
      successful_transfers: 15,
      wallets: 12,
      beneficiaries: 8,
    },
  })
  vi.mocked(listAdminUsers).mockResolvedValue({ users: [userRow], total: 25, limit: 10, offset: 0 })
  vi.mocked(getAdminUser).mockResolvedValue(userDetail)
})

describe('admin user management pages', () => {
  it('renders the employee ledger and applies verification filters and pagination', async () => {
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Users' })).toBeInTheDocument()
    expect(screen.getByText('All Employee')).toBeInTheDocument()
    expect(await screen.findByText('Samuel Osie')).toBeInTheDocument()
    expect(screen.getByText('Providus Bank')).toBeInTheDocument()
    expect(screen.getByText('Total Amount paid')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Unverified' }))
    await waitFor(() => expect(listAdminUsers).toHaveBeenLastCalledWith({ q: undefined, kyc_status: 'unverified', limit: 10, offset: 0 }))
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    await waitFor(() => expect(listAdminUsers).toHaveBeenLastCalledWith({ q: undefined, kyc_status: 'unverified', limit: 10, offset: 10 }))
  })

  it('opens the full user profile and switches through detail tabs', async () => {
    const user = userEvent.setup()
    renderPage('/admin/users/user-1')

    expect(await screen.findByRole('heading', { name: 'Samuel Osie' })).toBeInTheDocument()
    expect(screen.getByText('25th of month')).toBeInTheDocument()
    expect(screen.getByText('Financial Activity')).toBeInTheDocument()
    expect(screen.getAllByText('PAY-20251125-001')).toHaveLength(2)

    await user.click(screen.getByRole('tab', { name: 'Split' }))
    expect(screen.getByText('All Split Rules')).toBeInTheDocument()
    expect(screen.getAllByText('Emergency Fund').length).toBeGreaterThan(0)
    await user.click(screen.getByRole('tab', { name: 'Beneficiary' }))
    expect((await screen.findAllByText('Funke Adebayo')).length).toBeGreaterThan(0)
    await user.click(screen.getByRole('tab', { name: 'Profile & Verification' }))
    expect(await screen.findByText('KYC Verification Checklist:')).toBeInTheDocument()
    expect(screen.getByText('Salary Amount')).toBeInTheDocument()
    expect(screen.getByText('₦250,000')).toBeInTheDocument()
  })
})