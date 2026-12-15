import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getTransaction, listTransactions, receiptUrl, statementUrl, type Transaction } from '@/features/records/api'
import { TransactionsPage } from './TransactionsPage'

vi.mock('@/features/dashboard/TopNav', () => ({ TopNav: () => <header>Navigation</header> }))

vi.mock('@/features/records/api', () => ({
  getTransaction: vi.fn(),
  listTransactions: vi.fn(),
  receiptUrl: vi.fn((id: string) => `/api/v1/transactions/${id}/receipt`),
  statementUrl: vi.fn((format: string) => `/api/v1/statements?format=${format}`),
}))

const transaction: Transaction = {
  id: 'tx-0',
  reference: 'PAY-TEST-9901',
  type: 'wallet_allocation',
  direction: 'internal',
  amount: 15_000_000,
  label: 'Allocated Emergency Buffer',
  description: 'Wallet allocation',
  created_at: '2025-11-21T12:00:00Z',
  destination_name: 'Emergency Buffer',
  destination_type: 'wallet',
  category: 'emergency',
  transfer_status: '',
  transfer_reference: '',
  sender_name: '',
  account_name: '',
}

const transactions = Array.from({ length: 21 }, (_, index) => ({
  ...transaction,
  id: `tx-${index}`,
  reference: `PAY-TEST-${index}`,
  destination_name: index % 2 === 0 ? 'Emergency Buffer' : 'Funke Adebayo',
  destination_type: index % 2 === 0 ? 'wallet' : 'beneficiary',
  category: index % 2 === 0 ? 'emergency' : 'family',
}))

afterEach(() => {
  vi.clearAllMocks()
})

beforeEach(() => {
  vi.mocked(listTransactions).mockImplementation(async ({ limit = 10, offset = 0 }) => ({
    transactions: transactions.slice(offset, offset + limit),
    total: transactions.length,
    limit,
    offset,
  }))
})

function renderTransactionsPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <TransactionsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('TransactionsPage', () => {
  it('loads ten transactions at a time and applies the destination filter from the first page', async () => {
    const user = userEvent.setup()
    renderTransactionsPage()

    expect(await screen.findByText('PAY-TEST-0')).toBeInTheDocument()
    expect(listTransactions).toHaveBeenLastCalledWith(expect.objectContaining({ limit: 10, offset: 0 }))

    await user.click(screen.getByRole('button', { name: 'Next page' }))
    expect(await screen.findByText('PAY-TEST-10')).toBeInTheDocument()
    expect(listTransactions).toHaveBeenLastCalledWith(expect.objectContaining({ limit: 10, offset: 10 }))

    await user.click(screen.getByRole('button', { name: 'Beneficiary' }))
    await waitFor(() => {
      expect(listTransactions).toHaveBeenLastCalledWith(expect.objectContaining({
        destination_type: 'beneficiary',
        limit: 10,
        offset: 0,
      }))
    })
  })

  it('opens the transaction detail panel and closes it with Escape', async () => {
    const user = userEvent.setup()
    vi.mocked(getTransaction).mockResolvedValue({ transaction, entries: [] })
    renderTransactionsPage()

    await user.click(await screen.findByRole('button', { name: /PAY-TEST-0/ }))

    const dialog = await screen.findByRole('dialog', { name: 'Transaction Details' })
    expect(screen.getByText('Total Disbursed Amount')).toBeInTheDocument()
    expect(screen.getByText('₦150,000')).toBeInTheDocument()
    expect(within(dialog).getByText('Emergency Buffer')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Export' })).toHaveAttribute('href', '/api/v1/transactions/tx-0/receipt')

    await user.keyboard('{Escape}')
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
    expect(receiptUrl).toHaveBeenCalledWith('tx-0')
  })

  it('exports a CSV statement', () => {
    renderTransactionsPage()
    expect(screen.getByRole('link', { name: /Export Statement CSV/ })).toHaveAttribute(
      'href',
      '/api/v1/statements?format=csv',
    )
    expect(statementUrl).toHaveBeenCalledWith('csv')
  })
})