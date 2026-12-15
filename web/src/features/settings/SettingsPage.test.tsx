import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { getKYCStatus, updateMe } from '@/features/auth/api'
import { useMe } from '@/features/auth/useSession'
import {
  getIncomeProfile,
  getSalaryAccount,
  listWallets,
  saveIncomeProfile,
} from '@/features/destinations/api'
import { changePassword, closeAccount, getNotificationPreferences, updateNotificationPreferences } from './api'
import { SettingsPage } from './SettingsPage'

vi.mock('@/features/dashboard/TopNav', () => ({ TopNav: () => <header>Navigation</header> }))

vi.mock('@/features/auth/useSession', () => ({ useMe: vi.fn() }))

vi.mock('@/features/auth/api', () => ({
  getKYCStatus: vi.fn(),
  updateMe: vi.fn(),
}))

vi.mock('@/features/destinations/api', () => ({
  getIncomeProfile: vi.fn(),
  getSalaryAccount: vi.fn(),
  listWallets: vi.fn(),
  provisionSalaryAccount: vi.fn(),
  saveIncomeProfile: vi.fn(),
}))

vi.mock('./api', () => ({
  changePassword: vi.fn(),
  closeAccount: vi.fn(),
  exportDataUrl: () => '/api/v1/export',
  getNotificationPreferences: vi.fn(),
  updateNotificationPreferences: vi.fn(),
}))

const currentUser = {
  id: 'user-123456',
  first_name: 'Paul',
  last_name: 'Clarke',
  email: 'paul@example.com',
  phone: '+2348012345678',
  country: 'NG',
  kyc_status: 'approved' as const,
  email_verified: true,
  created_at: '2024-01-15T10:00:00Z',
}

const salaryAccount = {
  id: 'salary-1',
  account_number: '1029384756',
  bank_name: 'Providus Bank',
  account_name: 'Paul Clarke',
  status: 'active',
  salary_day: 28,
}

const wallet = {
  id: 'wallet-1',
  name: 'Emergency Buffer',
  category: 'emergency',
  target_amount: null,
  description: null,
  accent_color: 'orange' as const,
  balance: 22000000,
  total_allocated: 22000000,
  total_moved_back: 0,
  created_at: '2024-01-15T10:00:00Z',
  updated_at: '2024-01-15T10:00:00Z',
}

const incomeProfile = {
  income_source: 'salary' as const,
  employer_name: 'Talent Nation',
  business_type: null,
  business_category: null,
  monthly_amount: 85000000,
  payday: 28,
  updated_at: '2024-01-15T10:00:00Z',
}

const preferences = {
  in_app_enabled: true,
  email_kyc: true,
  email_salary_received: true,
  email_receipt: true,
  email_transfer_failed: true,
  email_monthly_summary: false,
}

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function close() {
    this.open = false
  }
})

afterEach(() => vi.clearAllMocks())

function renderSettingsPage() {
  vi.mocked(useMe).mockReturnValue({ data: currentUser } as never)
  vi.mocked(getKYCStatus).mockResolvedValue({ status: 'approved', next_step: 'complete', phone_required: false })
  vi.mocked(updateMe).mockResolvedValue({ user: currentUser })
  vi.mocked(getSalaryAccount).mockResolvedValue({ salary_account: salaryAccount })
  vi.mocked(getIncomeProfile).mockResolvedValue({ income_profile: incomeProfile })
  vi.mocked(listWallets).mockResolvedValue({ wallets: [wallet] })
  vi.mocked(saveIncomeProfile).mockResolvedValue({ income_profile: incomeProfile })
  vi.mocked(getNotificationPreferences).mockResolvedValue({ preferences })
  vi.mocked(updateNotificationPreferences).mockResolvedValue({ preferences })
  vi.mocked(changePassword).mockResolvedValue(undefined)
  vi.mocked(closeAccount).mockResolvedValue(undefined)

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('settings page', () => {
  it('renders account and wallet details alongside profile and salary settings', async () => {
    renderSettingsPage()

    expect(await screen.findByRole('heading', { name: 'Paul Clarke' })).toBeInTheDocument()
    expect(await screen.findByText('1029384756')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Emergency Buffer/ })).toHaveAttribute('href', '/wallets/wallet-1')
    expect(await screen.findByDisplayValue('Talent Nation')).toBeInTheDocument()
    expect(await screen.findByDisplayValue('850,000')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Notifications' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Security' })).toBeInTheDocument()
  })

  it('saves edited profile details and salary income in integer kobo', async () => {
    const user = userEvent.setup()
    renderSettingsPage()

    const firstName = await screen.findByLabelText('First name')
    await user.clear(firstName)
    await user.type(firstName, 'Paula')
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    await waitFor(() => expect(vi.mocked(updateMe).mock.calls[0]?.[0]).toEqual({
      first_name: 'Paula',
      last_name: 'Clarke',
      phone: '+2348012345678',
      country: 'NG',
    }))

    const amount = screen.getByRole('textbox', { name: 'Monthly Salary Amount' })
    await user.clear(amount)
    await user.type(amount, '95,000')
    await user.click(screen.getByRole('button', { name: 'Save salary details' }))

    await waitFor(() => expect(vi.mocked(saveIncomeProfile).mock.calls[0]?.[0]).toEqual({
      income_source: 'salary',
      employer_name: 'Talent Nation',
      monthly_amount: 9500000,
      payday: 28,
    }))
  })

  it('saves supported push preferences and explains SMS is unavailable', async () => {
    const user = userEvent.setup()
    renderSettingsPage()

    const pushSwitch = await screen.findByRole('switch', { name: 'Enable In-app notifications' })
    await user.click(pushSwitch)
    await waitFor(() => expect(vi.mocked(updateNotificationPreferences).mock.calls[0]?.[0]).toEqual({ in_app_enabled: false }))

    await user.click(screen.getByRole('tab', { name: 'SMS Alerts' }))
    expect(screen.getByText(/SMS alerts are not available yet/)).toBeInTheDocument()
  })
})