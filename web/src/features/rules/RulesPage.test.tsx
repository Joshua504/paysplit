import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { activateRule, createRule, getIncomeProfile, listBeneficiaries, listRules, listWallets } from '@/features/destinations/api'
import { RulesPage } from './RulesPage'

vi.mock('@/features/dashboard/TopNav', () => ({ TopNav: () => <header>Navigation</header> }))

vi.mock('@/features/destinations/api', () => ({
  activateRule: vi.fn(),
  createRule: vi.fn(),
  deleteRule: vi.fn(),
  getIncomeProfile: vi.fn(),
  listBeneficiaries: vi.fn(),
  listRules: vi.fn(),
  listWallets: vi.fn(),
  pauseRule: vi.fn(),
  updateRule: vi.fn(),
}))

const wallet = {
  id: 'wallet-1',
  name: 'Rent & Housing',
  category: 'rent',
  target_amount: null,
  description: null,
  accent_color: 'blue' as const,
  balance: 0,
  total_allocated: 0,
  total_moved_back: 0,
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

function renderRulesPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })

  vi.mocked(listRules).mockResolvedValue({ rules: [] })
  vi.mocked(getIncomeProfile).mockResolvedValue({
    income_profile: {
      income_source: 'salary',
      employer_name: null,
      business_type: null,
      business_category: null,
      monthly_amount: 85000000,
      payday: 25,
      updated_at: '2025-11-21T12:00:00Z',
    },
  })
  vi.mocked(listWallets).mockResolvedValue({ wallets: [wallet] })
  vi.mocked(listBeneficiaries).mockResolvedValue({ beneficiaries: [] })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/rules']}>
        <Routes>
          <Route path="/rules" element={<RulesPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('split rules page', () => {
  it('opens the reference-style create form and activates a fixed wallet allocation', async () => {
    const user = userEvent.setup()
    vi.mocked(createRule).mockResolvedValue({
      rule: {
        id: 'rule-1',
        name: 'Monthly Rent',
        destination_type: 'wallet',
        wallet_id: wallet.id,
        beneficiary_id: null,
        destination_name: wallet.name,
        method: 'fixed',
        value: 3000000,
        priority: 10,
        status: 'draft',
        activated_at: null,
        created_at: '2025-11-21T12:00:00Z',
        updated_at: '2025-11-21T12:00:00Z',
      },
    })
    vi.mocked(activateRule).mockResolvedValue({
      rule: {
        id: 'rule-1',
        name: 'Monthly Rent',
        destination_type: 'wallet',
        wallet_id: wallet.id,
        beneficiary_id: null,
        destination_name: wallet.name,
        method: 'fixed',
        value: 3000000,
        priority: 10,
        status: 'active',
        activated_at: '2025-11-21T12:00:00Z',
        created_at: '2025-11-21T12:00:00Z',
        updated_at: '2025-11-21T12:00:00Z',
      },
    })

    renderRulesPage()
    await user.click(await screen.findByRole('button', { name: 'Add New Rule' }))

    expect(screen.getByText('Configure automatic distribution of incoming funds according to your preferences.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Move to Wallet/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Priority')).toHaveValue('10')
    expect(screen.getByRole('combobox', { name: 'Select Wallet *' })).toHaveValue(wallet.id)

    await user.type(screen.getByLabelText('Rule Name *'), 'Monthly Rent')
    await user.click(screen.getByRole('button', { name: 'Fix Amount (₦)' }))
    await user.type(screen.getByPlaceholderText('e.g ₦30,000'), '30000')
    await user.click(screen.getByRole('button', { name: 'Activate Split Rule' }))

    expect(createRule).toHaveBeenCalledWith({
      name: 'Monthly Rent',
      destination_type: 'wallet',
      wallet_id: wallet.id,
      beneficiary_id: null,
      method: 'fixed',
      value: 3000000,
      priority: 10,
    })
    await waitFor(() => expect(activateRule).toHaveBeenCalledWith('rule-1'))
  })
})