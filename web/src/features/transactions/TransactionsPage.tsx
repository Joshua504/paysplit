import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Download, FileText, Search } from 'lucide-react'
import { TopNav } from '@/features/dashboard/TopNav'
import { formatNairaWhole } from '@/lib/money'
import { cn } from '@/lib/cn'
import { getTransaction, listTransactions, receiptUrl, statementUrl, type Transaction } from '@/features/records/api'
import {
  DestinationDialog,
  DialogButton,
  EmptyPanel,
  formatDateTime,
  PillTabs,
} from '@/features/destinations/ui'

type Direction = 'all' | Transaction['direction']

export function TransactionsPage() {
  const [search, setSearch] = useState('')
  const [direction, setDirection] = useState<Direction>('all')
  const [type, setType] = useState('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const params = useMemo(
    () => ({
      q: search.trim() || undefined,
      direction: direction === 'all' ? undefined : direction,
      type: type === 'all' ? undefined : type,
      limit: 100,
    }),
    [direction, search, type],
  )

  const query = useQuery({
    queryKey: ['transactions', params],
    queryFn: () => listTransactions(params),
  })

  const transactions = query.data?.transactions ?? []

  return (
    <div className="min-h-dvh bg-[#FBFDFF]">
      <TopNav active="Transactions" />

      <div className="mx-auto w-full max-w-[1440px] px-5 pt-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[26px] font-normal tracking-[-0.01em] text-[#171918]">Transactions</h1>
            <p className="mt-1 flex items-center gap-1.5 text-[13px]">
              <Link to="/dashboard" className="font-medium text-[#33A7F5] hover:underline">
                Dashboard
              </Link>
              <span className="text-[#BEC2CC]">/</span>
              <span className="text-[#6F7472]">Transactions</span>
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <a
              href={statementUrl('csv')}
              download
              className="flex h-10 items-center gap-1.5 rounded-[10px] border border-[#D0D5DD] bg-white px-4 text-[14px] font-medium text-[#344054] hover:bg-[#F9FAFB]"
            >
              <Download className="size-4" aria-hidden="true" />
              Export CSV
            </a>
            <a
              href={statementUrl('pdf')}
              download
              className="flex h-10 items-center gap-1.5 rounded-[10px] bg-[#33A7F5] px-4 text-[14px] font-medium text-white hover:bg-[#1E9AE8]"
            >
              <Download className="size-4" aria-hidden="true" />
              Export PDF
            </a>
          </div>
        </div>
      </div>

      <div className="mx-auto mt-5 w-full max-w-[1440px] px-5 pb-12">
        <section className="rounded-[32px] border border-[#E4E4E4] bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[18px] font-medium text-[#171918]">Activity</h2>
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="flex h-10 w-[240px] items-center gap-2 rounded-[10px] border border-[#E4E4E4] bg-white px-3">
                <Search className="size-4 shrink-0 text-[#6F7472]" aria-hidden="true" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search reference or destination"
                  aria-label="Search transactions"
                  className="min-w-0 flex-1 bg-transparent text-[13px] text-[#171918] outline-none placeholder:text-[#A0A5A3]"
                />
              </label>
              <select
                value={type}
                onChange={(event) => setType(event.target.value)}
                aria-label="Filter by type"
                className="h-10 rounded-[10px] border border-[#E4E4E4] bg-white px-3 text-[13px] text-[#171918] outline-none"
              >
                <option value="all">All types</option>
                <option value="salary_received">Salary</option>
                <option value="wallet_allocation">Allocations</option>
                <option value="transfer_succeeded">Payouts</option>
              </select>
              <PillTabs<Direction>
                value={direction}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'in', label: 'Money in' },
                  { value: 'out', label: 'Money out' },
                  { value: 'internal', label: 'Internal' },
                ]}
                onChange={setDirection}
              />
            </div>
          </div>

          <div className="mt-4 overflow-x-auto rounded-[16px] bg-[#F9F9F9]">
            <div className="min-w-[900px]">
              <div className="grid grid-cols-[170px_190px_minmax(0,1.4fr)_minmax(0,1fr)_120px_130px_24px] items-center gap-3 border-b border-[#E4E4E4] px-4 py-3 text-[12px] text-[#6F7472]">
                <span>Date</span>
                <span>Reference</span>
                <span>Description</span>
                <span>Destination</span>
                <span>Direction</span>
                <span className="text-right">Amount</span>
                <span aria-hidden="true" />
              </div>

              {transactions.map((transaction) => (
                <button
                  key={transaction.id}
                  type="button"
                  onClick={() => setSelectedId(transaction.id)}
                  className="grid w-full grid-cols-[170px_190px_minmax(0,1.4fr)_minmax(0,1fr)_120px_130px_24px] items-center gap-3 border-b border-[#EFEFEF] bg-white px-4 py-3.5 text-left text-[13px] transition-colors last:border-0 hover:bg-[#FBFDFF]"
                >
                  <span className="whitespace-nowrap text-[#555653]">{formatDateTime(transaction.created_at)}</span>
                  <span className="truncate font-mono text-[12px] text-[#555653]">{transaction.reference}</span>
                  <span className="truncate font-medium text-[#171918]">{transaction.label}</span>
                  <span className="truncate text-[#6F7472]">
                    {transaction.destination_name || transaction.sender_name || transaction.account_name || '—'}
                  </span>
                  <span>
                    <DirectionBadge direction={transaction.direction} />
                  </span>
                  <span className={cn('text-right font-semibold tabular-nums', amountColor(transaction.direction))}>
                    {signFor(transaction.direction)}
                    {formatNairaWhole(transaction.amount)}
                  </span>
                  <span className="text-[#BEC2CC]">›</span>
                </button>
              ))}

              {!query.isLoading && transactions.length === 0 && (
                <div className="p-4">
                  <EmptyPanel
                    icon={<FileText className="size-5" />}
                    title="No transactions found"
                    description="Try a different search or filter."
                  />
                </div>
              )}
            </div>
          </div>

          {query.data && (
            <p className="mt-4 text-[12px] text-[#6F7472]">
              Showing {transactions.length} of {query.data.total} transactions
            </p>
          )}
        </section>
      </div>

      {selectedId && <TransactionDetail id={selectedId} onClose={() => setSelectedId(null)} />}
    </div>
  )
}

function DirectionBadge({ direction }: { direction: Transaction['direction'] }) {
  const styles: Record<Transaction['direction'], string> = {
    in: 'bg-[#EAFFED] text-[#0F7A22]',
    out: 'bg-[#FFEDE8] text-[#C94830]',
    internal: 'bg-[#F4F4F3] text-[#6F7472]',
  }
  return (
    <span className={cn('inline-flex rounded-full px-2.5 py-1 text-[10px] font-medium capitalize', styles[direction])}>
      {direction === 'internal' ? 'Internal' : direction === 'in' ? 'In' : 'Out'}
    </span>
  )
}

function amountColor(direction: Transaction['direction']) {
  return direction === 'in' ? 'text-[#0F9523]' : direction === 'out' ? 'text-[#33A7F5]' : 'text-[#6F7472]'
}

function signFor(direction: Transaction['direction']) {
  return direction === 'in' ? '+' : direction === 'out' ? '−' : ''
}

function TransactionDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useQuery({
    queryKey: ['transaction', id],
    queryFn: () => getTransaction(id),
  })
  const transaction = query.data?.transaction
  const entries = query.data?.entries ?? []

  return (
    <DestinationDialog
      open
      onClose={onClose}
      title="Transaction details"
      footer={
        <>
          <DialogButton variant="secondary" onClick={onClose}>
            Close
          </DialogButton>
          <a
            href={receiptUrl(id)}
            download
            className="flex h-[52px] flex-1 items-center justify-center gap-1.5 rounded-[10px] bg-[#33A7F5] text-[15px] font-medium text-white hover:bg-[#1E9AE8]"
          >
            <Download className="size-4" aria-hidden="true" />
            Download receipt
          </a>
        </>
      }
    >
      {query.isLoading && <p className="py-8 text-center text-[13px] text-[#6F7472]">Loading…</p>}
      {query.isError && <p className="py-8 text-center text-[13px] text-[#C94830]">Could not load the transaction.</p>}
      {transaction && (
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-3 rounded-[12px] bg-[#F9F9F9] px-4 py-3">
            <div>
              <p className="text-[14px] font-semibold text-[#171918]">{transaction.label}</p>
              <p className="mt-1 font-mono text-[11px] text-[#6F7472]">{transaction.reference}</p>
              <p className="text-[11px] text-[#6F7472]">{formatDateTime(transaction.created_at)}</p>
            </div>
            <div className="text-right">
              <DirectionBadge direction={transaction.direction} />
              <p className={cn('mt-2 text-[20px] font-semibold tabular-nums', amountColor(transaction.direction))}>
                {signFor(transaction.direction)}
                {formatNairaWhole(transaction.amount)}
              </p>
            </div>
          </div>

          <dl className="space-y-3 text-[13px]">
            {transaction.destination_name && (
              <Row label="Destination" value={transaction.destination_name} />
            )}
            {transaction.sender_name && <Row label="Sender" value={transaction.sender_name} />}
            {transaction.account_name && <Row label="Account" value={transaction.account_name} />}
            {transaction.transfer_status && (
              <Row label="Transfer" value={`${transaction.transfer_status} · ${transaction.transfer_reference}`} />
            )}
          </dl>

          <div>
            <p className="mb-2 text-[12px] font-medium text-[#6F7472]">Ledger entries</p>
            <div className="overflow-hidden rounded-[12px] border border-[#EAECF0]">
              {entries.map((entry, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between gap-3 border-b border-[#EFEFEF] px-3 py-2.5 text-[12px] last:border-0"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[#171918]">{entry.account_name}</span>
                    <span className="block text-[10px] uppercase text-[#6F7472]">{entry.account_type}</span>
                  </span>
                  <span className="tabular-nums text-[#171918]">{formatNairaWhole(entry.amount)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </DestinationDialog>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-6 border-b border-[#EAECF0] pb-2.5">
      <dt className="text-[#6F7472]">{label}</dt>
      <dd className="text-right font-medium text-[#171918]">{value}</dd>
    </div>
  )
}
