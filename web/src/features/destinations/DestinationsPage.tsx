import { useMemo, useState } from 'react'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet as WalletIcon,
} from 'lucide-react'
import { TopNav } from '@/features/dashboard/TopNav'
import { ApiError } from '@/lib/api'
import { formatNairaWhole } from '@/lib/money'
import {
  deleteBeneficiary,
  deleteWallet,
  getSalaryAccount,
  listBeneficiaries,
  listRules,
  listWallets,
  walletActivity,
  type Beneficiary,
  type Wallet,
  type WalletActivity,
} from './api'
import { BeneficiaryModal } from './BeneficiaryModal'
import { WalletModal } from './WalletModal'
import {
  categoryLabels,
  DestinationDialog,
  DialogButton,
  EmptyPanel,
  formatDateTime,
  PillTabs,
  titleCase,
  WalletCard,
} from './ui'

type Tab = 'wallets' | 'beneficiaries'
type DeleteTarget = { type: 'wallet' | 'beneficiary'; id: string; name: string } | null

export function DestinationsPage({ tab }: { tab: Tab }) {
  const navigate = useNavigate()
  const walletsQuery = useQuery({
    queryKey: ['wallets'],
    queryFn: async () => (await listWallets()).wallets,
  })
  const beneficiariesQuery = useQuery({
    queryKey: ['beneficiaries'],
    queryFn: async () => (await listBeneficiaries()).beneficiaries,
  })
  const rulesQuery = useQuery({
    queryKey: ['rules'],
    queryFn: async () => (await listRules()).rules,
  })
  const salaryQuery = useQuery({
    queryKey: ['salary-account'],
    queryFn: getSalaryAccount,
  })

  const wallets = walletsQuery.data ?? []
  const beneficiaries = beneficiariesQuery.data ?? []
  const rules = rulesQuery.data ?? []

  const [walletModalOpen, setWalletModalOpen] = useState(false)
  const [editingWallet, setEditingWallet] = useState<Wallet | null>(null)
  const [beneficiaryModalOpen, setBeneficiaryModalOpen] = useState(false)
  const [editingBeneficiary, setEditingBeneficiary] = useState<Beneficiary | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null)

  const salaryDay = salaryQuery.data?.salary_account?.salary_day ?? null

  const openCreate = () => {
    if (tab === 'wallets') {
      setEditingWallet(null)
      setWalletModalOpen(true)
    } else {
      setEditingBeneficiary(null)
      setBeneficiaryModalOpen(true)
    }
  }

  return (
    <div className="min-h-dvh bg-[#FBFDFF]">
      <TopNav active="Destination" />

      <div className="mx-auto w-full max-w-[1440px] px-5 pt-6">
        <h1 className="text-[26px] font-normal tracking-[-0.01em] text-[#171918]">Destinations</h1>
        <p className="mt-1 text-[13px]">
          <Link to="/dashboard" className="font-medium text-[#33A7F5] hover:underline">
            Dashboard
          </Link>
          <span className="mx-1.5 text-[#A0A5A3]">/</span>
          <span className="text-[#6F7472]">Destinations</span>
        </p>
      </div>

      <div className="mx-auto mt-5 w-full max-w-[1440px] px-5 pb-10">
        <section className="rounded-[32px] border border-[#E4E4E4] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1 py-1">
            <PillTabs<Tab>
              value={tab}
              options={[
                { value: 'wallets', label: 'Wallets' },
                { value: 'beneficiaries', label: 'Beneficiary' },
              ]}
              onChange={(value) => navigate(value === 'wallets' ? '/wallets' : '/beneficiaries')}
            />
            <button
              type="button"
              onClick={openCreate}
              className="flex h-10 items-center gap-1.5 rounded-[9px] bg-[#33A7F5] px-4 text-[14px] font-medium text-white transition-colors hover:bg-[#1E9AE8]"
            >
              <Plus className="size-4" aria-hidden="true" />
              {tab === 'wallets' ? 'Create Wallet' : 'Add beneficiary'}
            </button>
          </div>

          {tab === 'wallets' ? (
            <WalletTab
              wallets={wallets}
              loading={walletsQuery.isLoading}
              error={walletsQuery.isError}
              onCreate={openCreate}
            />
          ) : (
            <BeneficiaryTab
              beneficiaries={beneficiaries}
              rules={rules}
              loading={beneficiariesQuery.isLoading}
              error={beneficiariesQuery.isError}
              salaryDay={salaryDay}
              onCreate={openCreate}
              onView={(beneficiary) => navigate(`/beneficiaries/${beneficiary.id}`)}
              onEdit={(beneficiary) => {
                setEditingBeneficiary(beneficiary)
                setBeneficiaryModalOpen(true)
              }}
              onDelete={(beneficiary) =>
                setDeleteTarget({ type: 'beneficiary', id: beneficiary.id, name: beneficiary.name })
              }
            />
          )}
        </section>
      </div>

      <WalletModal
        open={walletModalOpen}
        wallet={editingWallet}
        onCreateRule={(destinationId) => navigate('/rules', { state: { createRule: true, destinationType: 'wallet', destinationId } })}
        onClose={() => {
          setWalletModalOpen(false)
          setEditingWallet(null)
        }}
      />
      <BeneficiaryModal
        open={beneficiaryModalOpen}
        beneficiary={editingBeneficiary}
        onCreateRule={(destinationId) => navigate('/rules', { state: { createRule: true, destinationType: 'beneficiary', destinationId } })}
        onClose={() => {
          setBeneficiaryModalOpen(false)
          setEditingBeneficiary(null)
        }}
      />

      <DeleteDialog
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onDeleted={() => {
          setDeleteTarget(null)
          navigate(tab === 'wallets' ? '/wallets' : '/beneficiaries')
        }}
      />
    </div>
  )
}

function WalletTab({
  wallets,
  loading,
  error,
  onCreate,
}: {
  wallets: Wallet[]
  loading: boolean
  error: boolean
  onCreate: () => void
}) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'in' | 'out'>('all')
  const [page, setPage] = useState(1)
  const pageSize = 10

  // Fetch activity for every wallet; until transfers exist this is empty.
  const activityQueries = useQueries({
    queries: wallets.map((wallet) => ({
      queryKey: ['wallet-activity', wallet.id],
      queryFn: () => walletActivity(wallet.id),
      staleTime: 20_000,
    })),
  })

  const rows = useMemo(() => {
    const all = wallets.flatMap((wallet, index) => {
      const items = activityQueries[index]?.data?.activity ?? []
      return items.map((item) => ({ ...item, wallet }))
    })
    const term = search.trim().toLowerCase()
    return all
      .filter((row) => {
        if (filter === 'in' && row.amount >= 0) return false
        if (filter === 'out' && row.amount <= 0) return false
        if (!term) return true
        return (
          row.reference.toLowerCase().includes(term) ||
          row.wallet.name.toLowerCase().includes(term) ||
          (row.description ?? '').toLowerCase().includes(term)
        )
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
  }, [activityQueries, filter, search, wallets])
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize)

  if (error) {
    return (
      <p className="mt-4 rounded-xl bg-[#FFEDE8] px-4 py-3 text-[13px] text-[#C94830]">
        We could not load your wallets. Refresh the page or try again.
      </p>
    )
  }

  return (
    <>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {loading
          ? Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="h-[236px] animate-pulse rounded-[14px] bg-[#F4F4F3]" />
            ))
          : wallets.map((wallet) => <WalletCard key={wallet.id} wallet={wallet} />)}
      </div>

      {!loading && wallets.length === 0 && (
        <div className="mt-5">
          <EmptyPanel
            icon={<WalletIcon className="size-5" />}
            title="No wallets yet"
            description="Create a wallet for rent, emergency savings or anything you are saving toward."
            action={
              <button
                type="button"
                onClick={onCreate}
                className="flex h-10 items-center gap-1.5 rounded-[9px] bg-[#33A7F5] px-4 text-[14px] font-medium text-white hover:bg-[#1E9AE8]"
              >
                <Plus className="size-4" aria-hidden="true" />
                Create wallet
              </button>
            }
          />
        </div>
      )}

      <div className="mt-5 rounded-[18px] bg-[#F9F9F9] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[18px] font-medium text-[#171918]">All Wallet Activity</h2>
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex h-10 w-[190px] items-center gap-2 rounded-[9px] border border-[#E4E4E4] bg-white px-3">
              <Search className="size-4 shrink-0 text-[#6F7472]" aria-hidden="true" />
              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value)
                  setPage(1)
                }}
                placeholder="Search"
                aria-label="Search wallet activity"
                className="min-w-0 flex-1 bg-transparent text-[13px] text-[#171918] outline-none placeholder:text-[#A0A5A3]"
              />
            </label>
            <PillTabs
              value={filter}
              options={[
                { value: 'all', label: 'All' },
                { value: 'in', label: 'Money in' },
                { value: 'out', label: 'Money out' },
              ]}
              onChange={(value) => {
                setFilter(value)
                setPage(1)
              }}
            />
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-[12px] bg-white">
          <div className="min-w-[900px]">
            <div className="grid grid-cols-[28px_150px_minmax(0,1.2fr)_120px_190px_110px_120px_24px] items-center gap-3 border-b border-[#E4E4E4] bg-[#F9F9F9] px-4 py-3 text-[12px] text-[#6F7472]">
              <span aria-hidden="true" />
              <span>Reference</span>
              <span>Destination</span>
              <span>Category</span>
              <span>Date</span>
              <span>Status</span>
              <span>Amount</span>
              <span aria-hidden="true" />
            </div>
            {pageRows.map((row) => (
              <div
                key={`${row.id}-${row.wallet.id}`}
                className="grid grid-cols-[28px_150px_minmax(0,1.2fr)_120px_190px_110px_120px_24px] items-center gap-3 border-b border-[#EFEFEF] px-4 py-3.5 text-[13px] last:border-0"
              >
                <input type="checkbox" aria-label={`Select ${row.reference}`} className="size-4 accent-[#33A7F5]" />
                <span className="tabular min-w-0 truncate whitespace-nowrap text-[#555653]" title={row.reference}>{row.reference}</span>
                <span className="flex min-w-0 items-center gap-2">
                  <span className="grid size-5 place-items-center rounded-full bg-[#EAF6FF] text-[#33A7F5]">
                    <WalletIcon className="size-3" aria-hidden="true" />
                  </span>
                  <span className="truncate text-[#171918]">{row.wallet.name}</span>
                </span>
                <span>
                  <span className="rounded-[6px] bg-[#F4F4F3] px-2 py-1 text-[11px] text-[#171918]">
                    {categoryLabels[row.wallet.category] ?? titleCase(row.wallet.category)}
                  </span>
                </span>
                <span className="whitespace-nowrap text-[#555653]">{formatDateTime(row.created_at)}</span>
                <span>
                  <span className="rounded-full bg-[#EAFFED] px-2.5 py-1 text-[10px] font-medium text-[#589E67]">
                    Success
                  </span>
                </span>
                <span className={row.amount < 0 ? 'tabular font-medium text-[#33A7F5]' : 'tabular font-medium text-[#0F9523]'}>
                  {row.amount < 0 ? '-' : '+'}
                  {formatNairaWhole(Math.abs(row.amount))}
                </span>
                <ChevronRight className="size-4 text-[#6F7472]" aria-hidden="true" />
              </div>
            ))}
            {rows.length === 0 && (
              <p className="px-4 py-10 text-center text-[13px] text-[#6F7472]">
                No wallet activity yet. Allocations appear here after a salary split runs.
              </p>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#6F7472]">
          <span>
            Showing {pageRows.length} of {rows.length} activity entries
          </span>
          <Pagination page={page} pageCount={pageCount} onChange={setPage} />
        </div>
      </div>
    </>
  )
}

function BeneficiaryTab({
  beneficiaries,
  rules,
  loading,
  error,
  salaryDay,
  onCreate,
  onView,
  onEdit,
  onDelete,
}: {
  beneficiaries: Beneficiary[]
  rules: { beneficiary_id: string | null; status: string }[]
  loading: boolean
  error: boolean
  salaryDay: number | null
  onCreate: () => void
  onView: (beneficiary: Beneficiary) => void
  onEdit: (beneficiary: Beneficiary) => void
  onDelete: (beneficiary: Beneficiary) => void
}) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'active' | 'paused'>('all')
  const [page, setPage] = useState(1)
  const pageSize = 5

  const rows = useMemo(() => {
    const activeIds = new Set(rules.filter((rule) => rule.status === 'active').map((rule) => rule.beneficiary_id))
    const pausedIds = new Set(rules.filter((rule) => rule.status === 'paused').map((rule) => rule.beneficiary_id))
    const term = search.trim().toLowerCase()
    return beneficiaries.filter((beneficiary) => {
      if (filter === 'active' && !activeIds.has(beneficiary.id)) return false
      if (filter === 'paused' && !pausedIds.has(beneficiary.id)) return false
      if (!term) return true
      return (
        beneficiary.name.toLowerCase().includes(term) ||
        beneficiary.bank_name.toLowerCase().includes(term) ||
        beneficiary.account_name.toLowerCase().includes(term) ||
        beneficiary.category.toLowerCase().includes(term)
      )
    })
  }, [beneficiaries, filter, rules, search])
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize)

  const nextSplit = nextSalaryLabel(salaryDay)

  if (error) {
    return (
      <p className="mt-4 rounded-xl bg-[#FFEDE8] px-4 py-3 text-[13px] text-[#C94830]">
        We could not load your beneficiaries. Refresh the page or try again.
      </p>
    )
  }

  return (
    <div className="mt-5 rounded-[18px] bg-[#F9F9F9] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[18px] font-medium text-[#171918]">All Beneficiary</h2>
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex h-10 w-[190px] items-center gap-2 rounded-[9px] border border-[#E4E4E4] bg-white px-3">
            <Search className="size-4 shrink-0 text-[#6F7472]" aria-hidden="true" />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
              placeholder="Search"
              aria-label="Search beneficiaries"
              className="min-w-0 flex-1 bg-transparent text-[13px] text-[#171918] outline-none placeholder:text-[#A0A5A3]"
            />
          </label>
          <PillTabs
            value={filter}
            options={[
              { value: 'all', label: 'All' },
              { value: 'active', label: 'Active' },
              { value: 'paused', label: 'Paused' },
            ]}
            onChange={(value) => {
              setFilter(value)
              setPage(1)
            }}
          />
        </div>
      </div>

      <div className="mt-4 overflow-x-auto rounded-[12px] bg-white">
        <div className="min-w-[900px]">
          <div className="grid grid-cols-[28px_minmax(0,1.1fr)_minmax(0,1fr)_140px_130px_120px_100px] items-center gap-3 border-b border-[#E4E4E4] bg-[#F9F9F9] px-4 py-3 text-[12px] text-[#6F7472]">
            <span aria-hidden="true" />
            <span>Recipient / Entity</span>
            <span>Bank Name</span>
            <span>Account Number</span>
            <span>Category</span>
            <span>Next split</span>
            <span className="text-right">Action</span>
          </div>

          {pageRows.map((beneficiary) => (
            <div
              key={beneficiary.id}
              className="grid grid-cols-[28px_minmax(0,1.1fr)_minmax(0,1fr)_140px_130px_120px_100px] items-center gap-3 border-b border-[#EFEFEF] px-4 py-4 text-[13px] last:border-0"
            >
              <input type="checkbox" aria-label={`Select ${beneficiary.name}`} className="size-4 accent-[#33A7F5]" />
              <span className="truncate font-medium text-[#171918]">{beneficiary.name}</span>
              <span className="truncate text-[#171918]">{beneficiary.bank_name}</span>
              <span className="tabular text-[#171918]">{maskAccountNumber(beneficiary.account_number)}</span>
              <span>
                <span className="rounded-[6px] bg-[#F4F4F3] px-2 py-1 text-[11px] text-[#171918]">
                  {categoryLabels[beneficiary.category] ?? titleCase(beneficiary.category)}
                </span>
              </span>
              <span className="text-[#171918]">{nextSplit}</span>
              <span className="flex items-center justify-end gap-2.5 text-[#6F7472]">
                <button type="button" onClick={() => onView(beneficiary)} aria-label={`View ${beneficiary.name}`} className="hover:text-[#171918]">
                  <Eye className="size-4" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => onEdit(beneficiary)} aria-label={`Edit ${beneficiary.name}`} className="hover:text-[#171918]">
                  <Pencil className="size-4" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => onDelete(beneficiary)} aria-label={`Delete ${beneficiary.name}`} className="text-[#E65D48] hover:text-[#B42318]">
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </span>
            </div>
          ))}

          {loading && <p className="px-4 py-10 text-center text-[13px] text-[#6F7472]">Loading beneficiaries…</p>}
          {!loading && rows.length === 0 && (
            <div className="px-4 py-10 text-center">
              <p className="text-[13px] text-[#6F7472]">
                {beneficiaries.length === 0
                  ? 'No beneficiaries yet. Add the people and bills you pay every month.'
                  : 'No beneficiaries match this filter.'}
              </p>
              {beneficiaries.length === 0 && (
                <button type="button" onClick={onCreate} className="mt-3 text-[13px] font-medium text-[#33A7F5] hover:underline">
                  Add your first beneficiary
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#6F7472]">
        <p>Showing {pageRows.length} of {rows.length} activity entries</p>
        <Pagination page={page} pageCount={pageCount} onChange={setPage} />
      </div>
    </div>
  )
}

function Pagination({ page, pageCount, onChange }: { page: number; pageCount: number; onChange: (page: number) => void }) {
  if (pageCount <= 1) return null
  const pages = Array.from({ length: Math.min(pageCount, 5) }, (_, index) => {
    const first = Math.max(1, Math.min(page - 2, pageCount - 4))
    return first + index
  })

  return (
    <nav aria-label="Destination pages" className="flex items-center gap-1">
      <button
        type="button"
        aria-label="Previous page"
        disabled={page === 1}
        onClick={() => onChange(page - 1)}
        className="grid size-8 place-items-center rounded-full text-[#6F7472] hover:bg-white disabled:opacity-40"
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
      </button>
      {pages.map((pageNumber) => (
        <button
          key={pageNumber}
          type="button"
          aria-label={`Page ${pageNumber}`}
          aria-current={pageNumber === page ? 'page' : undefined}
          onClick={() => onChange(pageNumber)}
          className={`grid size-8 place-items-center rounded-full text-[12px] ${pageNumber === page ? 'bg-black text-white' : 'text-[#171918] hover:bg-white'}`}
        >
          {pageNumber}
        </button>
      ))}
      {pageCount > pages[pages.length - 1] && <span className="px-1 text-[#171918]">… {pageCount}</span>}
      <button
        type="button"
        aria-label="Next page"
        disabled={page === pageCount}
        onClick={() => onChange(page + 1)}
        className="grid size-8 place-items-center rounded-full bg-[#F2F2F2] text-[#171918] hover:bg-[#E9E9E9] disabled:opacity-40"
      >
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </nav>
  )
}

function maskAccountNumber(value: string) {
  if (value.includes('*')) return value
  return `*****${value.slice(-4)}`
}

function DeleteDialog({
  target,
  onClose,
  onDeleted,
}: {
  target: DeleteTarget
  onClose: () => void
  onDeleted: () => void
}) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: async () => {
      if (!target) return
      if (target.type === 'wallet') return deleteWallet(target.id)
      return deleteBeneficiary(target.id)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wallets'] })
      queryClient.invalidateQueries({ queryKey: ['beneficiaries'] })
      onDeleted()
    },
  })

  if (!target) return null
  const error = mutation.error instanceof ApiError ? mutation.error : null

  return (
    <DestinationDialog
      open
      onClose={onClose}
      title={`Delete ${target.type}?`}
      footer={
        <>
          <DialogButton variant="secondary" onClick={onClose}>
            Cancel
          </DialogButton>
          <DialogButton
            loading={mutation.isPending}
            onClick={() => mutation.mutate()}
            className="border-[#E65D48] bg-[#E65D48] hover:bg-[#B42318]"
          >
            Delete
          </DialogButton>
        </>
      }
    >
      <p className="text-[14px] leading-relaxed text-[#555653]">
        <strong className="text-[#171918]">{target.name}</strong> will be removed. Financial history is kept.
      </p>
      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-[#FFEDE8] px-3 py-2 text-[12px] text-[#C94830]">
          {error.message}
        </p>
      )}
    </DestinationDialog>
  )
}

function nextSalaryLabel(salaryDay: number | null): string {
  if (!salaryDay) return '—'
  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth()
  const lastDayOfMonth = new Date(year, month + 1, 0).getDate()
  let date = new Date(year, month, Math.min(salaryDay, lastDayOfMonth))
  if (date.getTime() <= now.getTime()) {
    const nextMonth = new Date(year, month + 1, 1)
    const nextLast = new Date(nextMonth.getFullYear(), nextMonth.getMonth() + 1, 0).getDate()
    date = new Date(nextMonth.getFullYear(), nextMonth.getMonth(), Math.min(salaryDay, nextLast))
  }
  const day = date.getDate()
  const suffix = day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th'
  return `${date.toLocaleDateString('en-NG', { month: 'short' })} ${day}${suffix}`
}

export type { WalletActivity }
