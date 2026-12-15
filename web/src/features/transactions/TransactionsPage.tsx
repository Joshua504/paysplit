import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Download, FileText, Search, WalletCards, X } from 'lucide-react'
import { TopNav } from '@/features/dashboard/TopNav'
import { formatNairaWhole } from '@/lib/money'
import { cn } from '@/lib/cn'
import { getTransaction, listTransactions, receiptUrl, statementUrl, type Transaction } from '@/features/records/api'
import { EmptyPanel, formatDateTime, titleCase } from '@/features/destinations/ui'

type DestinationFilter = 'all' | 'wallet' | 'beneficiary'
const PAGE_SIZE = 10

export function TransactionsPage() {
  const [search, setSearch] = useState('')
  const [destinationFilter, setDestinationFilter] = useState<DestinationFilter>('all')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const params = useMemo(
    () => ({
      q: search.trim() || undefined,
      destination_type: destinationFilter === 'all' ? undefined : destinationFilter,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    }),
    [destinationFilter, page, search],
  )

  const query = useQuery({
    queryKey: ['transactions', params],
    queryFn: () => listTransactions(params),
  })

  const transactions = query.data?.transactions ?? []
  const total = query.data?.total ?? 0
  const pageCount = Math.ceil(total / PAGE_SIZE)
  const pageNumbers = getPageNumbers(page, pageCount)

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
              className="flex h-[60px] items-center gap-2 rounded-[12px] bg-[#33A7F5] px-5 text-[14px] font-medium text-white transition-colors hover:bg-[#1E9AE8]"
            >
              <Download className="size-4" aria-hidden="true" />
              Export Statement CSV
            </a>
          </div>
        </div>
      </div>

      <div className="mx-auto mt-5 w-full max-w-[1440px] px-5 pb-12">
        <section className="rounded-[32px] border border-[#E4E4E4] bg-white p-3.5 sm:p-4">
          <div className="rounded-[24px] border border-[#E4E4E4] bg-[#F9F9F9] p-2 sm:p-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="px-2 text-[18px] font-medium text-[#171918]">Transaction &amp; Splits History</h2>
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="flex h-10 w-[min(240px,calc(100vw-48px))] items-center gap-2 rounded-[12px] border border-[#E4E4E4] bg-white px-3">
                <Search className="size-4 shrink-0 text-[#A0A5A3]" aria-hidden="true" />
                <input
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value)
                    setPage(1)
                  }}
                  placeholder="Search"
                  aria-label="Search transactions"
                  className="min-w-0 flex-1 bg-transparent text-[13px] text-[#171918] outline-none placeholder:text-[#6F7472]"
                />
              </label>
              <div role="group" aria-label="Filter transactions by destination" className="inline-flex h-10 items-center rounded-[12px] border border-[#E4E4E4] bg-[#F1F1F1] p-0.5">
                {([
                  { value: 'all', label: 'All' },
                  { value: 'wallet', label: 'Wallet' },
                  { value: 'beneficiary', label: 'Beneficiary' },
                ] as const).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={destinationFilter === option.value}
                    onClick={() => {
                      setDestinationFilter(option.value)
                      setPage(1)
                    }}
                    className={cn(
                      'h-8 rounded-[9px] px-3 text-[13px] transition-colors',
                      destinationFilter === option.value ? 'bg-white text-[#171918] shadow-sm' : 'text-[#171918] hover:bg-white/60',
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-2 overflow-x-auto rounded-[22px] border border-[#E4E4E4] bg-white">
            <div className="min-w-[1000px]">
              <div className="grid grid-cols-[28px_minmax(180px,1.1fr)_minmax(220px,1.25fr)_minmax(130px,.8fr)_minmax(165px,1fr)_100px_minmax(110px,.7fr)_20px] items-center gap-3 border-b border-[#E4E4E4] px-3 py-3.5 text-[12px] text-[#6F7472] sm:px-4">
                <span className="grid size-3.5 place-items-center rounded-[3px] border border-[#D9DDE2]" aria-hidden="true" />
                <span>Reference</span>
                <span>Destination</span>
                <span>Category</span>
                <span>Date</span>
                <span>Status</span>
                <span className="text-right">Amount</span>
                <span aria-hidden="true" />
              </div>

              {transactions.map((transaction) => (
                <button
                  key={transaction.id}
                  type="button"
                  onClick={() => setSelectedId(transaction.id)}
                  className="grid w-full grid-cols-[28px_minmax(180px,1.1fr)_minmax(220px,1.25fr)_minmax(130px,.8fr)_minmax(165px,1fr)_100px_minmax(110px,.7fr)_20px] items-center gap-3 border-b border-[#E4E4E4] bg-white px-3 py-[11px] text-left text-[13px] transition-colors last:border-0 hover:bg-[#FBFDFF] sm:px-4"
                >
                  <span className="grid size-3.5 place-items-center rounded-[3px] border border-[#D9DDE2]" aria-hidden="true" />
                  <span className="truncate text-[#303330]">{transaction.reference}</span>
                  <span className="flex min-w-0 items-center gap-3">
                    <DestinationIcon transaction={transaction} />
                    <span className="truncate text-[#303330]">{getDestinationName(transaction)}</span>
                  </span>
                  <span className="min-w-0">
                    <span className="inline-block max-w-full truncate rounded-[8px] border border-[#E4E4E4] bg-[#F9F9F9] px-2.5 py-1 text-[12px] text-[#171918]">
                      {transaction.category ? titleCase(transaction.category) : transaction.type === 'salary_received' ? 'Salary' : 'Other'}
                    </span>
                  </span>
                  <span className="whitespace-nowrap text-[#303330]">{formatDateTime(transaction.created_at)}</span>
                  <span><TransactionStatus transaction={transaction} /></span>
                  <span className={cn('text-right tabular-nums', amountColor(transaction))}>
                    {signFor(transaction.direction)}
                    {formatNairaWhole(transaction.amount)}
                  </span>
                  <ChevronRight className="size-5 text-[#555653]" aria-hidden="true" />
                </button>
              ))}

              {query.isLoading && (
                <p className="px-4 py-8 text-center text-[13px] text-[#6F7472]">Loading transactions…</p>
              )}

              {query.isError && (
                <p className="px-4 py-8 text-center text-[13px] text-[#C94830]">Could not load transactions. Please try again.</p>
              )}

              {!query.isLoading && !query.isError && transactions.length === 0 && (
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

          <div className="flex flex-wrap items-center justify-between gap-3 px-2 pb-1 pt-3 text-[13px]">
            <p className="text-[#808080]">
              Showing {transactions.length} of {total.toLocaleString('en-NG')} activity entries
            </p>
            {pageCount > 1 && (
              <nav aria-label="Transaction pages" className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous page"
                  disabled={page <= 1 || query.isFetching}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  className="grid size-9 place-items-center rounded-full text-[#BEC2CC] hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
                {pageNumbers.map((pageNumber, index) => pageNumber === 'ellipsis' ? (
                  <span key={`ellipsis-${index}`} className="px-1 text-[#171918]" aria-hidden="true">…</span>
                ) : (
                  <button
                    key={pageNumber}
                    type="button"
                    aria-label={`Page ${pageNumber}`}
                    aria-current={pageNumber === page ? 'page' : undefined}
                    disabled={query.isFetching}
                    onClick={() => setPage(pageNumber)}
                    className={cn(
                      'grid size-8 place-items-center rounded-full text-[12px] text-[#171918] transition-colors disabled:opacity-60',
                      pageNumber === page ? 'bg-black text-white' : 'hover:bg-white',
                    )}
                  >
                    {pageNumber}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label="Next page"
                  disabled={page >= pageCount || query.isFetching}
                  onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
                  className="grid size-9 place-items-center rounded-full bg-[#F2F2F2] text-[#171918] hover:bg-[#E9E9E9] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              </nav>
            )}
          </div>
          </div>
        </section>
      </div>

      {selectedId && <TransactionDetail id={selectedId} onClose={() => setSelectedId(null)} />}
    </div>
  )
}

function getPageNumbers(page: number, pageCount: number): (number | 'ellipsis')[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, index) => index + 1)
  if (page <= 4) return [1, 2, 3, 4, 5, 'ellipsis', pageCount]
  if (page >= pageCount - 3) return [1, 'ellipsis', pageCount - 4, pageCount - 3, pageCount - 2, pageCount - 1, pageCount]
  return [1, 'ellipsis', page - 1, page, page + 1, 'ellipsis', pageCount]
}

function getDestinationName(transaction: Transaction) {
  if (transaction.destination_name) return transaction.destination_name
  if (transaction.sender_name) return transaction.sender_name
  if (transaction.account_name) return transaction.account_name
  return transaction.type === 'salary_received' ? 'Salary Account' : '—'
}

function DestinationIcon({ transaction }: { transaction: Transaction }) {
  if (transaction.destination_type === 'wallet') {
    return <span className="grid size-5 shrink-0 place-items-center rounded-[4px] bg-[#F0F9FF] text-[#33A7F5]"><WalletCards className="size-3.5" aria-hidden="true" /></span>
  }
  if (transaction.destination_type === 'beneficiary') {
    return <span className="grid size-5 shrink-0 place-items-center rounded-[4px] bg-[#FFF2EF] text-[#E74A35]"><ArrowUpRight className="size-3.5" aria-hidden="true" /></span>
  }
  return <span className="grid size-5 shrink-0 place-items-center rounded-[4px] bg-[#EFFAF2] text-[#19A34A]"><ArrowDownLeft className="size-3.5" aria-hidden="true" /></span>
}

function TransactionStatus({ transaction }: { transaction: Transaction }) {
  const status = transaction.transfer_status || (
    transaction.type === 'transfer_started' ? 'processing' :
      transaction.type === 'transfer_failed' ? 'failed' :
        transaction.type === 'transfer_reversed' ? 'reversed' : 'successful'
  )
  const successful = status === 'successful'
  const waiting = status === 'queued' || status === 'processing'
  return (
    <span className={cn(
      'inline-flex whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-medium',
      successful ? 'bg-[#EDF7F0] text-[#4C9B60]' : waiting ? 'bg-[#FFF6E5] text-[#A56A00]' : 'bg-[#FFF0ED] text-[#C94830]',
    )}>
      {successful ? 'Success' : titleCase(status)}
    </span>
  )
}

function amountColor(transaction: Transaction) {
  if (transaction.direction === 'in') return 'text-[#0F9523]'
  if (transaction.destination_type === 'beneficiary') return 'text-[#E74735]'
  return 'text-[#33A7F5]'
}

function signFor(direction: Transaction['direction']) {
  return direction === 'in' ? '' : '−'
}

function TransactionDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useQuery({
    queryKey: ['transaction', id],
    queryFn: () => getTransaction(id),
  })
  const transaction = query.data?.transaction

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[70] flex justify-end bg-black/40" role="presentation">
      <button type="button" className="absolute inset-0 cursor-default" aria-label="Close transaction details" onClick={onClose} />
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Transaction Details"
        className="relative mr-1 mt-1 flex max-h-[calc(100dvh-8px)] w-[min(400px,calc(100vw-8px))] flex-col overflow-hidden border-2 border-[#33A7F5] bg-white shadow-[0_24px_70px_-20px_rgba(0,0,0,0.3)]"
      >
        <div className="flex h-[66px] shrink-0 items-center justify-between border-b border-[#EAECF0] px-5">
          <h2 className="text-[14px] font-semibold text-[#344054]">Transaction Details</h2>
          <button type="button" aria-label="Close transaction details" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-[#667085] hover:bg-[#F4F4F3]">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {query.isLoading && <p className="px-5 py-10 text-center text-[13px] text-[#6F7472]">Loading transaction…</p>}
        {query.isError && <p className="px-5 py-10 text-center text-[13px] text-[#C94830]">Could not load the transaction.</p>}
        {transaction && (
          <>
            <div className="flex-1 overflow-y-auto bg-[#F5F7FA] p-4">
              <div className="border-b border-[#E8E8E8] bg-white px-4 py-5 text-center">
                <p className="text-[11px] text-[#667085]">Total Disbursed Amount</p>
                <p className="mt-1 text-[30px] font-bold leading-tight tracking-[-0.03em] text-black">{formatNairaWhole(transaction.amount)}</p>
                <div className="mt-2 flex justify-center"><TransactionStatus transaction={transaction} /></div>
              </div>
              <dl className="space-y-4 bg-white px-4 py-5 text-[11px]">
                <Row label="Recipient / Destination" value={getDestinationName(transaction)} />
                <Row label="Destination Type" value={transaction.destination_type ? titleCase(transaction.destination_type) : 'Salary Account'} />
                <Row label="Timestamp" value={formatDetailTimestamp(transaction.created_at)} />
                <Row label="Settlement Reference" value={`Ref: ${transaction.transfer_reference || transaction.reference}`} />
              </dl>
            </div>
            <div className="flex h-[62px] shrink-0 items-center justify-end border-t border-[#EAECF0] bg-white px-5">
              <a href={receiptUrl(id)} download className="flex items-center gap-1.5 text-[12px] font-medium text-[#171918] hover:underline">
                <Download className="size-3.5" aria-hidden="true" />
                Export
              </a>
            </div>
          </>
        )}
      </section>
    </div>
  )
}

function formatDetailTimestamp(value: string) {
  const date = new Date(value)
  const day = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  const time = date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
  return `${day} at ${time}`
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-[#8A8F98]">{label}</dt>
      <dd className="text-right font-medium text-[#171918]">{value}</dd>
    </div>
  )
}
