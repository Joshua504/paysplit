import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminDashboardPage } from './AdminPages'
import { getAdminStats, listAdminSalaries, listAdminUsers } from './api'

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

vi.mock('./useAdminSession', () => ({
  useAdminMe: () => ({ data: { name: 'Marcus Blake' } }),
}))

const users = [
  {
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
    salary_volume: 85_000_000,
    last_salary_amount: 25_000_000,
    last_salary_paid_at: '2025-11-25T12:00:00.000Z',
  },
]

const salaries = [
  {
    id: 'salary-1',
    user_id: 'user-1',
    name: 'Samuel Osie',
    email: 'samuelosie@company.com',
    amount: 85_000_000,
    paid_at: '2025-11-25T12:00:00.000Z',
    provider_reference: 'pay-sal-8374',
    run_id: 'run-1',
    run_status: 'successful',
    allocated_total: 80_000_000,
  },
]

function renderOverview() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AdminDashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.mocked(getAdminStats).mockResolvedValue({
    stats: {
      users: 8,
      approved_users: 5,
      unverified_users: 1,
      salaries: 7,
      salary_volume: 5_561_250_000,
      salary_recipients: 7,
      split_runs: 7,
      successful_transfers: 5,
      wallets: 4,
      beneficiaries: 3,
    },
  })
  vi.mocked(listAdminUsers).mockResolvedValue({ users, total: users.length, limit: 10, offset: 0 })
  vi.mocked(listAdminSalaries).mockResolvedValue({ salaries })
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('AdminDashboardPage', () => {
  it('renders the admin overview totals and latest activity tables', async () => {
    renderOverview()

    expect(await screen.findByRole('heading', { name: /Good (Morning|Afternoon|Evening), Marcus!/ })).toBeInTheDocument()
    expect(await screen.findByText('Total Users')).toBeInTheDocument()
    expect(screen.getByText('Verified Users')).toBeInTheDocument()
    expect(screen.getByText('Pending Verification')).toBeInTheDocument()
    expect(screen.getByText('Total Salary Paid')).toBeInTheDocument()
    expect(screen.getByText('₦55,612,500')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Recent Users' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Recent Salary payment' })).toBeInTheDocument()
    expect(screen.getAllByText('Samuel Osie')).toHaveLength(2)
    expect(screen.getByText('pay-sal-8374')).toBeInTheDocument()
    expect(screen.getByText('Disbursed to 7 employees')).toBeInTheDocument()
  })

  it('searches recent users and links each row to its filtered list', async () => {
    const user = userEvent.setup()
    renderOverview()

    const search = await screen.findByRole('textbox', { name: 'Search recent users' })
    await user.type(search, 'Samuel')

    await waitFor(() => expect(listAdminUsers).toHaveBeenCalledWith({ q: 'Samuel' }))
    expect(screen.getByRole('link', { name: 'View Samuel Osie' })).toHaveAttribute(
      'href',
      '/admin/users?q=samuelosie%40company.com',
    )
  })
})