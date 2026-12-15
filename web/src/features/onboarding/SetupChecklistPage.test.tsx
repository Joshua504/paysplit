import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import {
  createBeneficiary,
  createWallet,
  getIncomeProfile,
  getSalaryAccount,
  listBanks,
  listBeneficiaries,
  listRules,
  listWallets,
  lookupAccount,
} from '@/features/destinations/api'
import { SetupChecklistPage } from './SetupChecklistPage'

vi.mock('@/features/dashboard/DashboardPage', () => ({ DashboardPage: () => null }))

vi.mock('@/features/destinations/api', () => ({
  activateRule: vi.fn(),
  createBeneficiary: vi.fn(),
  createRule: vi.fn(),
  createWallet: vi.fn(),
  getIncomeProfile: vi.fn(),
  getSalaryAccount: vi.fn(),
  listBanks: vi.fn(),
  listBeneficiaries: vi.fn(),
  listRules: vi.fn(),
  listWallets: vi.fn(),
  lookupAccount: vi.fn(),
  provisionSalaryAccount: vi.fn(),
  saveIncomeProfile: vi.fn(),
  updateSalaryDay: vi.fn(),
}))

afterEach(() => {
  vi.clearAllMocks()
})

describe('SetupChecklistPage', () => {
  it('does not block navigation on refresh and makes the saved beneficiary available to the first-rule step', async () => {
    const user = userEvent.setup()
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    const wallet = {
      id: 'wallet-1',
      name: 'Emergency fund',
      category: 'savings',
      target_amount: null,
      description: null,
      accent_color: 'green' as const,
      balance: 0,
      total_allocated: 0,
      total_moved_back: 0,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    }
    const beneficiary = {
      id: 'beneficiary-1',
      name: 'Ada Lovelace',
      category: 'family',
      bank_code: '044',
      bank_name: 'Access Bank',
      account_number: '1234567890',
      account_name: 'Ada Lovelace',
      narration: '',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    }
    let resolveBeneficiaryRefresh: ((result: { beneficiaries: typeof beneficiary[] }) => void) | undefined
    let resolveWalletRefresh: ((result: { wallets: typeof wallet[] }) => void) | undefined

    vi.mocked(getIncomeProfile).mockResolvedValue({ income_profile: null })
    vi.mocked(getSalaryAccount).mockResolvedValue({ salary_account: null })
    vi.mocked(listWallets).mockImplementation(() => {
      if (vi.mocked(listWallets).mock.calls.length === 1) {
        return Promise.resolve({ wallets: [] })
      }
      return new Promise((resolve) => {
        resolveWalletRefresh = resolve
      })
    })
    vi.mocked(listBeneficiaries).mockImplementation(() => {
      if (vi.mocked(listBeneficiaries).mock.calls.length === 1) {
        return Promise.resolve({ beneficiaries: [] })
      }
      return new Promise((resolve) => {
        resolveBeneficiaryRefresh = resolve
      })
    })
    vi.mocked(listRules).mockResolvedValue({ rules: [] })
    vi.mocked(listBanks).mockResolvedValue({ banks: [{ code: '044', name: 'Access Bank' }] })
    vi.mocked(createWallet).mockResolvedValue({ wallet })
    vi.mocked(createBeneficiary).mockResolvedValue({ beneficiary })
    vi.mocked(lookupAccount).mockRejectedValue(new Error('Lookup unavailable'))

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <SetupChecklistPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Skip' }))
    await user.click(screen.getByRole('button', { name: 'Skip' }))
    await user.type(screen.getByLabelText('Wallet Name *'), 'Emergency fund')
    await user.click(screen.getByRole('checkbox', { name: 'No Targeted Amount' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))

    await waitFor(() => expect(resolveWalletRefresh).toBeDefined())
    expect(createWallet).toHaveBeenCalledWith({
      name: 'Emergency fund',
      category: 'emergency',
      target_amount: null,
      accent_color: 'green',
    })
    expect(screen.getByRole('heading', { name: 'Create First Recipient/Beneficiary' })).toBeInTheDocument()
    await act(async () => resolveWalletRefresh?.({ wallets: [wallet] }))

    await screen.findByRole('option', { name: 'Access Bank' })
    await user.selectOptions(screen.getByLabelText('Bank Name *'), '044')
    await user.type(screen.getByLabelText('Account Number (10 Digits)'), '1234567890')
    await user.type(await screen.findByPlaceholderText('Account name'), 'Ada Lovelace')
    await user.click(screen.getByRole('button', { name: 'Create Split Rule' }))

    await waitFor(() => expect(resolveBeneficiaryRefresh).toBeDefined())
    await screen.findByRole('heading', { name: 'Create First Split Rule' })
    await user.click(screen.getByRole('radio', { name: /Send to Beneficiary/ }))
    expect(screen.getByRole('option', { name: 'Ada Lovelace' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fix Amount (₦)' })).toHaveAttribute('aria-pressed', 'true')

    await act(async () => resolveBeneficiaryRefresh?.({ beneficiaries: [beneficiary] }))

    queryClient.clear()
  })

  it('continues when the wallet already exists after a previous create attempt', async () => {
    const user = userEvent.setup()
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    const wallet = {
      id: 'wallet-1',
      name: 'Emergency fund',
      category: 'savings',
      target_amount: null,
      description: null,
      accent_color: 'green' as const,
      balance: 0,
      total_allocated: 0,
      total_moved_back: 0,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    }

    vi.mocked(getIncomeProfile).mockResolvedValue({ income_profile: null })
    vi.mocked(getSalaryAccount).mockResolvedValue({ salary_account: null })
    vi.mocked(listWallets).mockResolvedValue({ wallets: [wallet] })
    vi.mocked(listBeneficiaries).mockResolvedValue({ beneficiaries: [] })
    vi.mocked(listRules).mockResolvedValue({ rules: [] })
    vi.mocked(listBanks).mockResolvedValue({ banks: [] })
    vi.mocked(createWallet).mockRejectedValue(
      new ApiError(409, { code: 'wallet_name_taken', message: 'You already have a wallet with this name.' }),
    )

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <SetupChecklistPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Skip' }))
    await user.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.getByRole('heading', { name: 'Create First Wallet' })).toBeInTheDocument()
    await user.type(screen.getByLabelText('Wallet Name *'), wallet.name)
    await user.click(screen.getByRole('button', { name: 'Next' }))

    await screen.findByRole('heading', { name: 'Create First Recipient/Beneficiary' })
    expect(createWallet).toHaveBeenCalledOnce()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    queryClient.clear()
  })

  it('continues to the first-rule step when the beneficiary was already created', async () => {
    const user = userEvent.setup()
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    const wallet = {
      id: 'wallet-1',
      name: 'Emergency fund',
      category: 'savings',
      target_amount: null,
      description: null,
      accent_color: 'green' as const,
      balance: 0,
      total_allocated: 0,
      total_moved_back: 0,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    }

    vi.mocked(getIncomeProfile).mockResolvedValue({ income_profile: null })
    vi.mocked(getSalaryAccount).mockResolvedValue({ salary_account: null })
    vi.mocked(listWallets).mockResolvedValue({ wallets: [wallet] })
    vi.mocked(listBeneficiaries).mockResolvedValue({ beneficiaries: [] })
    vi.mocked(listRules).mockResolvedValue({ rules: [] })
    vi.mocked(listBanks).mockResolvedValue({ banks: [{ code: '044', name: 'Access Bank' }] })
    vi.mocked(createWallet).mockRejectedValue(
      new ApiError(409, { code: 'wallet_name_taken', message: 'You already have a wallet with this name.' }),
    )
    vi.mocked(createBeneficiary).mockRejectedValue(
      new ApiError(409, { code: 'beneficiary_exists', message: 'You already added this account.' }),
    )
    vi.mocked(lookupAccount).mockRejectedValue(new Error('Lookup unavailable'))

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <SetupChecklistPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Skip' }))
    await user.click(screen.getByRole('button', { name: 'Skip' }))
    await user.type(screen.getByLabelText('Wallet Name *'), wallet.name)
    await user.click(screen.getByRole('button', { name: 'Next' }))

    await screen.findByRole('heading', { name: 'Create First Recipient/Beneficiary' })
    await screen.findByRole('option', { name: 'Access Bank' })
    await user.selectOptions(screen.getByLabelText('Bank Name *'), '044')
    await user.type(screen.getByLabelText('Account Number (10 Digits)'), '1234567890')
    await user.type(await screen.findByPlaceholderText('Account name'), 'Ada Lovelace')
    await user.click(screen.getByRole('button', { name: 'Create Split Rule' }))

    await screen.findByRole('heading', { name: 'Create First Split Rule' })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    queryClient.clear()
  })
})