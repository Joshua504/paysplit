import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { listTransactions } from '@/features/records/api'
import { BeneficiaryDetailPage } from './BeneficiaryDetailPage'
import { DestinationsPage } from './DestinationsPage'
import { RulesPage } from '@/features/rules/RulesPage'
import {
  getBeneficiary,
  getIncomeProfile,
  getSalaryAccount,
  listBanks,
  listBeneficiaries,
  listRules,
  listWallets,
  walletActivity,
} from './api'

vi.mock('@/features/dashboard/TopNav', () => ({ TopNav: () => <header>Navigation</header> }))

vi.mock('@/features/records/api', () => ({ listTransactions: vi.fn() }))

vi.mock('./api', () => ({
  getBeneficiary: vi.fn(),
  getSalaryAccount: vi.fn(),
  getIncomeProfile: vi.fn(),
  listBanks: vi.fn(),
  listBeneficiaries: vi.fn(),
  listRules: vi.fn(),
  listWallets: vi.fn(),
  walletActivity: vi.fn(),
  deleteBeneficiary: vi.fn(),
  deleteWallet: vi.fn(),
  createBeneficiary: vi.fn(),
  createWallet: vi.fn(),
  updateBeneficiary: vi.fn(),
  updateWallet: vi.fn(),
  activateRule: vi.fn(),
  createRule: vi.fn(),
  deleteRule: vi.fn(),
  pauseRule: vi.fn(),
  updateRule: vi.fn(),
}))

const beneficiary = {
  id: 'beneficiary-1',
  name: 'Funke Adebayo',
  category: 'food',
  bank_code: '057',
  bank_name: 'Zenith Bank PLC',
  account_number: '*****4857',
  account_name: 'Funke Adebayo',
  narration: 'Monthly support',
  created_at: '2025-11-21T12:00:00Z',
  updated_at: '2025-11-21T12:00:00Z',
}

const rule = {
  id: 'rule-1',
  name: 'Monthly support',
  destination_type: 'beneficiary' as const,
  wallet_id: null,
  beneficiary_id: beneficiary.id,
  destination_name: beneficiary.name,
  method: 'percentage' as const,
  value: 2000,
  priority: 1,
  status: 'active' as const,
  activated_at: '2025-11-21T12:00:00Z',
  created_at: '2025-11-21T12:00:00Z',
  updated_at: '2025-11-21T12:00:00Z',
}

afterEach(() => vi.clearAllMocks())

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function close() {
    this.open = false
  }
})

function renderDestinationRoutes(initialEntry = '/beneficiaries') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/wallets" element={<DestinationsPage tab="wallets" />} />
          <Route path="/beneficiaries" element={<DestinationsPage tab="beneficiaries" />} />
          <Route path="/beneficiaries/:id" element={<BeneficiaryDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function renderRuleRoute() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[{
        pathname: '/rules',
        state: { createRule: true, destinationType: 'beneficiary', destinationId: beneficiary.id },
      }]}>
        <Routes>
          <Route path="/rules" element={<RulesPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('destination pages', () => {
  it('truncates long wallet activity references without hiding the full value', async () => {
    const wallet = {
      id: 'wallet-1',
      name: 'Emergency Fund',
      category: 'savings',
      target_amount: null,
      description: null,
      accent_color: 'blue' as const,
      balance: 0,
      total_allocated: 0,
      total_moved_back: 0,
      created_at: '2025-11-21T12:00:00Z',
      updated_at: '2025-11-21T12:00:00Z',
    }
    const reference = 'wallet-b7f22cf6-a394-45e8-912e-645e9133a8b1'
    vi.mocked(listWallets).mockResolvedValue({ wallets: [wallet] })
    vi.mocked(listBeneficiaries).mockResolvedValue({ beneficiaries: [] })
    vi.mocked(listRules).mockResolvedValue({ rules: [] })
    vi.mocked(getSalaryAccount).mockResolvedValue({ salary_account: null })
    vi.mocked(walletActivity).mockResolvedValue({ activity: [{
      id: 'activity-1',
      reference,
      type: 'allocation',
      description: 'Emergency Fund',
      amount: -3000000,
      created_at: '2026-12-15T13:56:00Z',
    }] })

    renderDestinationRoutes('/wallets')

    const referenceCell = await screen.findByText(reference)
    expect(referenceCell).toHaveClass('min-w-0', 'truncate')
    expect(referenceCell).toHaveAttribute('title', reference)
    expect(referenceCell.parentElement).toHaveTextContent('Emergency Fund')
  })

  it('shows masked beneficiary details and opens the full detail screen', async () => {
    const user = userEvent.setup()
    vi.mocked(listWallets).mockResolvedValue({ wallets: [] })
    vi.mocked(listBeneficiaries).mockResolvedValue({ beneficiaries: [beneficiary] })
    vi.mocked(listRules).mockResolvedValue({ rules: [rule] })
    vi.mocked(getSalaryAccount).mockResolvedValue({ salary_account: null })
    vi.mocked(walletActivity).mockResolvedValue({ activity: [] })
    vi.mocked(getBeneficiary).mockResolvedValue({ beneficiary })
    vi.mocked(listTransactions).mockResolvedValue({ transactions: [], total: 0, limit: 10, offset: 0 })

    renderDestinationRoutes()

    expect(await screen.findByText('*****4857')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'View Funke Adebayo' }))

    expect(await screen.findByRole('heading', { name: 'Transfer History' })).toBeInTheDocument()
    expect(screen.getByText('Monthly support')).toBeInTheDocument()
    expect(screen.getByText('Zenith Bank PLC')).toBeInTheDocument()
    expect(listTransactions).toHaveBeenCalledWith(expect.objectContaining({
      destination_type: 'beneficiary',
      q: beneficiary.name,
      limit: 10,
      offset: 0,
    }))
  })

  it('shows the reference save and create-rule actions in the add-beneficiary dialog', async () => {
    const user = userEvent.setup()
    vi.mocked(listWallets).mockResolvedValue({ wallets: [] })
    vi.mocked(listBeneficiaries).mockResolvedValue({ beneficiaries: [] })
    vi.mocked(listRules).mockResolvedValue({ rules: [] })
    vi.mocked(getSalaryAccount).mockResolvedValue({ salary_account: null })
    vi.mocked(walletActivity).mockResolvedValue({ activity: [] })
    vi.mocked(listBanks).mockResolvedValue({ banks: [] })

    renderDestinationRoutes()
    await user.click(await screen.findByRole('button', { name: 'Add beneficiary' }))

    expect(screen.getByRole('dialog', { name: 'Add Recipient/Beneficiary' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Create Rule' })).toBeDisabled()
  })

  it('opens a rule form preselected to the destination sent from the create dialog', async () => {
    vi.mocked(listWallets).mockResolvedValue({ wallets: [] })
    vi.mocked(listBeneficiaries).mockResolvedValue({ beneficiaries: [beneficiary] })
    vi.mocked(listRules).mockResolvedValue({ rules: [] })
    vi.mocked(getIncomeProfile).mockResolvedValue({ income_profile: null })

    renderRuleRoute()

    expect(await screen.findByRole('dialog', { name: 'Create Split Rule' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Send to Beneficiary/ })).toHaveAttribute('aria-pressed', 'true')
    await screen.findByRole('option', { name: beneficiary.name })
    expect(screen.getByRole('combobox', { name: 'Select Beneficiary *' })).toHaveValue(beneficiary.id)
  })
})