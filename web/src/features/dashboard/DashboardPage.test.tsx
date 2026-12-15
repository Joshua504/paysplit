import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DashboardPage } from './DashboardPage'

vi.mock('@/features/auth/useSession', () => ({
  useMe: () => ({ data: { first_name: 'Paul', last_name: 'Clarke', kyc_status: 'pending' } }),
}))

vi.mock('@/features/auth/api', () => ({ logout: vi.fn() }))

vi.mock('@/features/destinations/api', () => ({
  getIncomeProfile: vi.fn().mockResolvedValue({ income_profile: null }),
  getSalaryAccount: vi.fn().mockResolvedValue({
    salary_account: {
      account_number: '1029384756',
      account_name: 'Paul Clarke',
      bank_name: 'Providus Bank',
    },
  }),
  listBeneficiaries: vi.fn().mockResolvedValue({ beneficiaries: [] }),
  listRules: vi.fn().mockResolvedValue({ rules: [] }),
  listWallets: vi.fn().mockResolvedValue({ wallets: [] }),
}))

vi.mock('@/features/records/api', () => ({
  getDashboard: vi.fn().mockResolvedValue({ dashboard: {} }),
}))

vi.mock('@/features/settings/api', () => ({
  listNotifications: vi.fn().mockResolvedValue({ notifications: [] }),
  markAllNotificationsRead: vi.fn(),
  markNotificationRead: vi.fn(),
}))

afterEach(() => {
  vi.clearAllMocks()
})

function renderDashboard() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('DashboardPage', () => {
  it('opens and closes the onboarding checklist from the dashboard callout', async () => {
    const user = userEvent.setup()
    renderDashboard()

    await user.click(screen.getByRole('button', { name: 'Complete Onboarding' }))

    expect(await screen.findByRole('dialog', { name: 'Complete Onboarding' })).toBeInTheDocument()
    expect(screen.getByText('Complete your account setup')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Complete Onboarding' })).not.toBeInTheDocument()
  })

  it('shows live salary account details in the account dialog', async () => {
    const user = userEvent.setup()
    renderDashboard()

    await user.click(screen.getByRole('button', { name: 'Account menu' }))

    expect(await screen.findByRole('dialog', { name: 'Paul Clarke' })).toBeInTheDocument()
    expect(await screen.findByText('1029384756')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Paul Clarke' })).not.toBeInTheDocument()
  })
})