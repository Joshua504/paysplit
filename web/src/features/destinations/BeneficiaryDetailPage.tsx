import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ChevronLeft, ChevronRight, Upload } from 'lucide-react'
import { TopNav } from '@/features/dashboard/TopNav'
import { listTransactions } from '@/features/records/api'
import { formatNairaWhole } from '@/lib/money'
import { getBeneficiary, listRules } from './api'
import { categoryLabels, formatDateTime, titleCase } from './ui'

const PAGE_SIZE = 10

export function BeneficiaryDetailPage() {
  const { id = '' } = useParams()
  const [page, setPage] = useState(1)
  const beneficiaryQuery = useQuery({
    queryKey: ['beneficiary', id],
    queryFn: async () => (await getBeneficiary(id)).beneficiary,
    enabled: Boolean(id),
  })
  const rulesQuery = useQuery({ queryKey: ['rules'], queryFn: async () => (await listRules()).rules })
  const beneficiary = beneficiaryQuery.data
  const rule = rulesQuery.data?.find((item) => item.beneficiary_id === id)
  const transactionsQuery = useQuery({
    queryKey: ['beneficiary-transactions', id, beneficiary?.name, page],
    queryFn: () => listTransactions({
      destination_type: 'beneficiary',
      q: beneficiary?.name,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    }),
    enabled: Boolean(beneficiary),
  })

  if (beneficiaryQuery.isLoading) {
    return (
      <div className="min-h-dvh bg-[#FBFDFF]">
        <TopNav active="Destination" />
        <div className="mx-auto max-w-[1440px] px-5 py-10">
          <div className="h-[520px] animate-pulse rounded-[32px] bg-white" />
        </div>
      </div>
    )
  }

  if (beneficiaryQuery.isError || !beneficiary) {
    return (
      <div className="min-h-dvh bg-[#FBFDFF]">
        <TopNav active="Destination" />
        <div className="mx-auto max-w-[720px] px-5 py-16 text-center">
          <p className="text-[14px] text-[#6F7472]">We could not find this beneficiary.</p>
          <Link to="/beneficiaries" className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#33A7F5] hover:underline">
            <ArrowLeft className="size-4" aria-hidden="true" /> Back to destinations
          </Link>
        </div>
      </div>
    )
  }

  const transactions = transactionsQuery.data?.transactions ?? []
  const total = transactionsQuery.data?.total ?? 0
  const pageCount = Math.ceil(total / PAGE_SIZE)

  return (
    <div className="min-h-dvh bg-[#FBFDFF]">
      <TopNav active="Destination" />

      <div className="mx-auto w-full max-w-[1440px] px-5 pt-6">
        <h1 className="text-[26px] font-normal tracking-[-0.01em] text-[#171918]">Destinations</h1>
        <p className="mt-1 flex items-center gap-1.5 text-[13px]">
          <Link to="/dashboard" className="font-medium text-[#33A7F5] hover:underline">Dashboard</Link>
          <span className="text-[#BEC2CC]">/</span>
          <Link to="/beneficiaries" className="font-medium text-[#33A7F5] hover:underline">Destinations</Link>
          <span className="text-[#BEC2CC]">/</span>
          <span className="text-[#6F7472]">{beneficiary.name}</span>
        </p>
      </div>

      <div className="mx-auto mt-5 w-full max-w-[1440px] px-5 pb-12">
        <section className="rounded-[32px] border border-[#E4E4E4] bg-white p-4 sm:p-5">
          <div className="mb-5 flex items-center gap-3">
            <Link to="/beneficiaries" aria-label="Back to beneficiaries" className="grid size-9 place-items-center rounded-lg hover:bg-[#F9F9F9]">
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>
            <h2 className="text-[20px] font-medium text-[#171918]">{beneficiary.name}</h2>
          </div>

          <div className="grid items-start gap-4 xl:grid-cols-[420px_minmax(0,1fr)]">
            <aside className="rounded-[24px] border border-[#E4E4E4] bg-[#F9F9F9] p-2">
              <div className="rounded-[20px] bg-gradient-to-b from-[#EAF6FF] to-white p-5">
                <h3 className="text-[16px] font-medium text-[#171918]">Linked Rule</h3>
                {rule ? (
                  <>
                    <p className="mt-7 text-[13px] text-[#4F4E55]">Allocation Method &amp; Value</p>
                    <p className="mt-1 text-[30px] font-semibold text-[#171918]">{formatRuleValue(rule.method, rule.value)}</p>
                    <Link to="/rules" className="mt-4 flex h-10 items-center justify-center rounded-[10px] border border-[#33A7F5] text-[13px] font-medium text-[#33A7F5] hover:bg-[#EAF6FF]">
                      Reconfigure Rule
                    </Link>
                    <p className="mt-4 text-[12px] text-[#727A90]">
                      Last Modified: {new Date(rule.updated_at).toLocaleDateString('en-NG', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </p>
                  </>
                ) : (
                  <div className="mt-5">
                    <p className="text-[13px] text-[#6F7472]">No split rule is linked to this beneficiary yet.</p>
                    <Link to="/rules" className="mt-3 inline-flex h-9 items-center rounded-[10px] bg-[#33A7F5] px-4 text-[13px] font-medium text-white hover:bg-[#1E9AE8]">
                      Create rule
                    </Link>
                  </div>
                )}
              </div>

              <dl className="mt-3 rounded-[20px] border border-[#E4E4E4] bg-white p-4">
                <InfoRow label="Account Number" value={beneficiary.account_number} prominent />
                <InfoRow label="Account Name" value={beneficiary.account_name || beneficiary.name} />
                <InfoRow label="Bank Name" value={beneficiary.bank_name} />
                <InfoRow label="Category" value={categoryLabels[beneficiary.category] ?? titleCase(beneficiary.category)} />
                <InfoRow label="Narration" value={beneficiary.narration || '—'} />
              </dl>
            </aside>

            <section className="rounded-[24px] bg-[#F9F9F9] p-2 sm:p-3">
              <div className="flex flex-wrap items-center justify-between gap-3 px-2 py-2">
                <h3 className="text-[18px] font-medium text-[#171918]">Transfer History</h3>
                <Link to="/transactions" className="flex h-9 items-center gap-1.5 rounded-[10px] border border-[#E4E4E4] bg-white px-3 text-[12px] font-medium text-[#344054] hover:bg-[#F9FAFB]">
                  <Upload className="size-3.5" aria-hidden="true" /> View all
                </Link>
              </div>

              <div className="mt-2 overflow-x-auto rounded-[18px] border border-[#E4E4E4] bg-white">
                <div className="min-w-[850px]">
                  <div className="grid grid-cols-[minmax(150px,1fr)_minmax(180px,1.2fr)_100px_150px_90px_120px_20px] items-center gap-3 border-b border-[#E4E4E4] px-3 py-3 text-[12px] text-[#6F7472] sm:px-4">
                    <span>Reference</span>
                    <span>Destination</span>
                    <span>Category</span>
                    <span>Date</span>
                    <span>Status</span>
                    <span className="text-right">Amount</span>
                    <span aria-hidden="true" />
                  </div>
                  {transactions.map((transaction) => (
                    <div key={transaction.id} className="grid grid-cols-[minmax(150px,1fr)_minmax(180px,1.2fr)_100px_150px_90px_120px_20px] items-center gap-3 border-b border-[#E4E4E4] px-3 py-3.5 text-[13px] last:border-0 sm:px-4">
                      <span className="truncate text-[#303330]">{transaction.reference}</span>
                      <span className="truncate text-[#303330]">{transaction.destination_name || beneficiary.name}</span>
                      <span><span className="rounded-[8px] border border-[#E4E4E4] bg-[#F9F9F9] px-2 py-1 text-[12px]">{categoryLabels[transaction.category] ?? titleCase(transaction.category || 'salary')}</span></span>
                      <span className="whitespace-nowrap text-[#303330]">{formatDateTime(transaction.created_at)}</span>
                      <span><TransactionStatus status={transaction.transfer_status} /></span>
                      <span className={`text-right tabular-nums ${transaction.direction === 'in' ? 'text-[#0F9523]' : 'text-[#E74A35]'}`}>
                        {transaction.direction === 'in' ? '+' : '-'}{formatNairaWhole(Math.abs(transaction.amount))}
                      </span>
                      <ChevronRight className="size-4 text-[#555653]" aria-hidden="true" />
                    </div>
                  ))}
                  {transactionsQuery.isLoading && <p className="px-4 py-10 text-center text-[13px] text-[#6F7472]">Loading transfers…</p>}
                  {transactionsQuery.isError && <p className="px-4 py-10 text-center text-[13px] text-[#C94830]">Could not load transfer history.</p>}
                  {!transactionsQuery.isLoading && !transactionsQuery.isError && transactions.length === 0 && (
                    <p className="px-4 py-10 text-center text-[13px] text-[#6F7472]">No transfers to this beneficiary yet.</p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 px-2 pb-1 pt-3 text-[12px] text-[#808080]">
                <span>Showing {transactions.length} of {total.toLocaleString('en-NG')} activity entries</span>
                <nav aria-label="Transfer history pages" className="flex items-center gap-1">
                  <button type="button" aria-label="Previous page" disabled={page <= 1 || transactionsQuery.isFetching} onClick={() => setPage((current) => Math.max(1, current - 1))} className="grid size-8 place-items-center rounded-full text-[#BEC2CC] hover:bg-white disabled:opacity-40">
                    <ChevronLeft className="size-4" aria-hidden="true" />
                  </button>
                  {pageCount > 0 && <span className="grid size-8 place-items-center rounded-full bg-black text-[12px] text-white">{page}</span>}
                  {pageCount > page && <span className="px-1">… {pageCount}</span>}
                  <button type="button" aria-label="Next page" disabled={pageCount === 0 || page >= pageCount || transactionsQuery.isFetching} onClick={() => setPage((current) => Math.min(pageCount, current + 1))} className="grid size-8 place-items-center rounded-full bg-[#F2F2F2] text-[#171918] hover:bg-[#E9E9E9] disabled:opacity-40">
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </button>
                </nav>
              </div>
            </section>
          </div>
        </section>
      </div>
    </div>
  )
}

function InfoRow({ label, value, prominent = false }: { label: string; value: string; prominent?: boolean }) {
  return (
    <div className="border-b border-[#F0F0F0] py-3 last:border-0 last:pb-0">
      <dt className="text-[12px] text-[#8A8A8A]">{label}</dt>
      <dd className={prominent ? 'mt-1 break-all text-[24px] font-medium text-[#171918]' : 'mt-0.5 break-words text-[14px] font-medium text-[#171918]'}>{value}</dd>
    </div>
  )
}

function TransactionStatus({ status }: { status: string }) {
  const normalized = status.toLowerCase()
  const label = normalized ? titleCase(normalized) : 'Success'
  const success = !normalized || ['success', 'successful', 'completed', 'paid'].includes(normalized)
  return (
    <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${success ? 'bg-[#EFF7F1] text-[#589E67]' : 'bg-[#FFF6DB] text-[#8A5A00]'}`}>
      {label}
    </span>
  )
}

function formatRuleValue(method: string, value: number) {
  return method === 'percentage' ? `${value / 100}%` : formatNairaWhole(value)
}