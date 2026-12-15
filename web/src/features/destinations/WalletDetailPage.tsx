import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRightLeft,
  ChevronRight,
  Pencil,
  Trash2,
} from 'lucide-react'
import { TopNav } from '@/features/dashboard/TopNav'
import { ApiError } from '@/lib/api'
import { formatNairaWhole, koboToPlain, parseNairaToKobo } from '@/lib/money'
import {
  deleteWallet,
  getWallet,
  moveWalletToSalary,
  walletActivity,
  type Wallet,
} from './api'
import { WalletModal } from './WalletModal'
import {
  categoryLabels,
  DestinationDialog,
  DialogButton,
  DestinationField,
  formatDateTime,
  StripedProgress,
  titleCase,
} from './ui'

export function WalletDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [editOpen, setEditOpen] = useState(false)
  const [moveOpen, setMoveOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const walletQuery = useQuery({
    queryKey: ['wallet', id],
    queryFn: async () => (await getWallet(id)).wallet,
    enabled: Boolean(id),
  })
  const activityQuery = useQuery({
    queryKey: ['wallet-activity', id],
    queryFn: async () => (await walletActivity(id)).activity,
    enabled: Boolean(id),
  })

  const wallet = walletQuery.data
  const activity = activityQuery.data ?? []

  if (walletQuery.isLoading) {
    return (
      <div className="min-h-dvh bg-[#FBFDFF]">
        <TopNav active="Destination" />
        <div className="mx-auto max-w-[1440px] px-5 py-10">
          <div className="h-[360px] animate-pulse rounded-[32px] bg-white" />
        </div>
      </div>
    )
  }

  if (walletQuery.isError || !wallet) {
    return (
      <div className="min-h-dvh bg-[#FBFDFF]">
        <TopNav active="Destination" />
        <div className="mx-auto max-w-[720px] px-5 py-16 text-center">
          <p className="text-[14px] text-[#6F7472]">We could not find this wallet.</p>
          <Link to="/wallets" className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#33A7F5] hover:underline">
            <ArrowLeft className="size-4" aria-hidden="true" /> Back to wallets
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-dvh bg-[#FBFDFF]">
      <TopNav active="Destination" />

      <div className="mx-auto w-full max-w-[1440px] px-5 pt-6">
        <h1 className="text-[26px] font-normal tracking-[-0.01em] text-[#171918]">Destinations</h1>
        <p className="mt-1 flex items-center gap-1.5 text-[13px]">
          <Link to="/wallets" className="font-medium text-[#33A7F5] hover:underline">
            Wallets
          </Link>
          <ChevronRight className="size-3.5 text-[#A0A5A3]" aria-hidden="true" />
          <span className="text-[#6F7472]">{wallet.name}</span>
        </p>
      </div>

      <div className="mx-auto mt-5 w-full max-w-[1440px] px-5 pb-12">
        <section className="rounded-[32px] border border-[#E4E4E4] bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <Link
                to="/wallets"
                aria-label="Back to wallets"
                className="grid size-9 place-items-center rounded-lg text-[#171918] hover:bg-[#F9F9F9]"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
              </Link>
              <div>
                <h2 className="text-[20px] font-medium text-[#171918]">{wallet.name}</h2>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="flex h-9 items-center gap-1.5 rounded-[10px] bg-white px-3 text-[13px] font-medium text-[#171918] hover:bg-[#F9F9F9]"
              >
                <Pencil className="size-3.5" aria-hidden="true" /> Edit Wallet
              </button>
              <button
                type="button"
                onClick={() => setMoveOpen(true)}
                className="flex h-9 items-center gap-1.5 rounded-[10px] bg-[#33A7F5] px-4 text-[13px] font-medium text-white hover:bg-[#1E9AE8]"
              >
                <ArrowRightLeft className="size-3.5" aria-hidden="true" /> Move
              </button>
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="grid size-9 place-items-center rounded-[10px] text-[#C94830] hover:bg-[#FFEDE8]"
                aria-label="Delete wallet"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard label="Available Balance" value={formatNairaWhole(wallet.balance)} />
            <SummaryCard label="Total Allocated" value={formatNairaWhole(wallet.total_allocated)} hint="Cumulative salary split" />
            <SummaryCard label="Total Moved back" value={formatNairaWhole(wallet.total_moved_back)} hint="Transferred to main salary" />
            <div className="min-h-[150px] rounded-[20px] bg-gradient-to-b from-[#EAF6FF] to-white p-5">
              <p className="text-[16px] font-medium text-[#171918]">Goal Progress Target</p>
              {wallet.target_amount ? (
                <>
                  <div className="mt-9 flex items-center justify-between text-[12px] text-[#555653]">
                    <span>Target: {formatNairaWhole(wallet.target_amount)}</span>
                    <span className="font-semibold text-[#171918]">
                      {Math.round((wallet.balance / wallet.target_amount) * 100)}%
                    </span>
                  </div>
                  <div className="mt-2"><StripedProgress percent={(wallet.balance / wallet.target_amount) * 100} /></div>
                </>
              ) : (
                <p className="mt-9 text-[13px] text-[#6F7472]">No target amount set</p>
              )}
            </div>
          </div>

          <div className="mt-7">
            <h3 className="text-[18px] font-medium text-[#171918]">Linked Rule</h3>
            {wallet.linked_rule ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-[#E4E4E4] p-4">
                <div>
                  <p className="text-[13px] text-[#4F4E55]">Allocation Method/Value</p>
                  <p className="mt-1 text-[18px] font-semibold text-[#121212]">
                    {wallet.linked_rule.method === 'percentage'
                      ? `${wallet.linked_rule.value / 100}%`
                      : formatNairaWhole(wallet.linked_rule.value)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[13px] text-[#727A90]">
                    Last Modified: {new Date(wallet.updated_at).toLocaleDateString('en-NG', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </p>
                  <Link
                    to="/rules"
                    className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#33A7F5] px-3 text-[13px] font-medium text-[#33A7F5] hover:bg-[#EAF6FF]"
                  >
                    Reconfigure Rule
                  </Link>
                </div>
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-dashed border-[#D0D5DD] p-5">
                <p className="text-[13px] text-[#6F7472]">
                  No split rule is linked to this wallet yet. Create a rule to fund it every payday.
                </p>
                <Link
                  to="/rules"
                  className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[#33A7F5] px-3 text-[13px] font-medium text-white hover:bg-[#1E9AE8]"
                >
                  Create rule
                </Link>
              </div>
            )}
          </div>

          <div className="mt-4 rounded-[24px] bg-[#F9F9F9] p-3 sm:p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] font-medium text-[#171918]">Wallet Transaction History</h3>
              <span className="text-[12px] text-[#6F7472]">{activity.length} entries</span>
            </div>
            <div className="mt-4 overflow-x-auto rounded-[18px] border border-[#E4E4E4] bg-white">
              <div className="min-w-[950px]">
                <div className="grid grid-cols-[minmax(160px,1fr)_minmax(180px,1.2fr)_120px_180px_100px_130px_20px] gap-3 border-b border-[#E4E4E4] px-4 py-3 text-[12px] text-[#6F7472]">
                  <span>Reference</span>
                  <span>Destination</span>
                  <span>Category</span>
                  <span>Date</span>
                  <span>Status</span>
                  <span className="text-right">Amount</span>
                  <span aria-hidden="true" />
                </div>
                {activity.map((item) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-[minmax(160px,1fr)_minmax(180px,1.2fr)_120px_180px_100px_130px_20px] items-center gap-3 border-b border-[#E4E4E4] px-4 py-3.5 text-[13px] last:border-0"
                  >
                    <span className="tabular truncate text-[#555653]">{item.reference}</span>
                    <span className="truncate text-[#171918]">{item.description || wallet.name}</span>
                    <span><span className="rounded-[8px] border border-[#E4E4E4] bg-[#F9F9F9] px-2.5 py-1 text-[12px]">{categoryLabels[wallet.category] ?? titleCase(wallet.category)}</span></span>
                    <span className="text-[#555653]">{formatDateTime(item.created_at)}</span>
                    <span><span className="rounded-full bg-[#EFF7F1] px-2.5 py-1 text-[11px] font-medium text-[#589E67]">Success</span></span>
                    <span className={item.amount < 0 ? 'tabular text-right font-medium text-[#33A7F5]' : 'tabular text-right font-medium text-[#0F9523]'}>
                      {item.amount < 0 ? '-' : '+'}
                      {formatNairaWhole(Math.abs(item.amount))}
                    </span>
                    <ChevronRight className="size-4 text-[#555653]" aria-hidden="true" />
                  </div>
                ))}
                {activity.length === 0 && (
                  <p className="px-4 py-10 text-center text-[13px] text-[#6F7472]">
                    No activity yet. This wallet is funded when a salary split runs.
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>

      <WalletModal open={editOpen} wallet={wallet} onClose={() => setEditOpen(false)} />
      <MoveDialog
        open={moveOpen}
        wallet={wallet}
        onClose={() => setMoveOpen(false)}
        onMoved={() => {
          queryClient.invalidateQueries({ queryKey: ['wallet', id] })
          queryClient.invalidateQueries({ queryKey: ['wallet-activity', id] })
          queryClient.invalidateQueries({ queryKey: ['wallets'] })
          queryClient.invalidateQueries({ queryKey: ['salary-account'] })
        }}
      />
      <DeleteWalletDialog
        open={deleteOpen}
        wallet={wallet}
        onClose={() => setDeleteOpen(false)}
        onDeleted={() => {
          queryClient.invalidateQueries({ queryKey: ['wallets'] })
          navigate('/wallets')
        }}
      />
    </div>
  )
}

function SummaryCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-h-[150px] rounded-[20px] bg-gradient-to-b from-[#EAF6FF] to-white p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[16px] font-medium text-[#171918]">{label}</p>
        <ChevronRight className="size-4 text-[#555653]" aria-hidden="true" />
      </div>
      <p className="mt-8 text-[30px] font-semibold tracking-[-0.02em] text-[#171918]">{value}</p>
      {hint && <p className="mt-1 text-[13px] text-[#555653]">{hint}</p>}
    </div>
  )
}

function MoveDialog({
  open,
  wallet,
  onClose,
  onMoved,
}: {
  open: boolean
  wallet: Wallet
  onClose: () => void
  onMoved: () => void
}) {
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  // One key per dialog session so retries cannot double-move money.
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID())

  const mutation = useMutation({
    mutationFn: async () => {
      const kobo = parseNairaToKobo(amount)
      if (!kobo || kobo <= 0) throw new Error('Enter an amount greater than zero.')
      if (kobo > wallet.balance) throw new Error('You cannot move more than the wallet balance.')
      return moveWalletToSalary(wallet.id, kobo, idempotencyKey)
    },
    onSuccess: (result) => {
      setSuccess(`Moved ${formatNairaWhole(result.moved)} back to your salary account.`)
      setAmount('')
      setIdempotencyKey(crypto.randomUUID())
      onMoved()
    },
    onError: (err) =>
      setError(err instanceof ApiError ? (Object.values(err.fields ?? {})[0] ?? err.message) : (err as Error).message),
  })

  return (
    <DestinationDialog
      open={open}
      onClose={onClose}
      title="Move money to salary account"
      footer={
        <>
          <DialogButton variant="secondary" onClick={onClose}>
            Close
          </DialogButton>
          <DialogButton
            loading={mutation.isPending}
            onClick={() => {
              setError('')
              setSuccess('')
              mutation.mutate()
            }}
          >
            Move money
          </DialogButton>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-[12px] bg-[#F9F9F9] px-4 py-3 text-[13px]">
          <span className="text-[#6F7472]">Available in wallet</span>
          <span className="font-semibold text-[#171918]">{formatNairaWhole(wallet.balance)}</span>
        </div>
        <DestinationField
          label="Amount (₦)"
          placeholder={koboToPlain(wallet.balance) || '0'}
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
        {success && <p className="rounded-lg bg-[#EAFFED] px-3 py-2 text-[12px] text-[#0F7A22]">{success}</p>}
        {(error || mutation.error) && (
          <p role="alert" className="rounded-lg bg-[#FFEDE8] px-3 py-2 text-[12px] text-[#C94830]">
            {error || (mutation.error as Error).message}
          </p>
        )}
      </div>
    </DestinationDialog>
  )
}

function DeleteWalletDialog({
  open,
  wallet,
  onClose,
  onDeleted,
}: {
  open: boolean
  wallet: Wallet
  onClose: () => void
  onDeleted: () => void
}) {
  const mutation = useMutation({
    mutationFn: () => deleteWallet(wallet.id),
    onSuccess: onDeleted,
  })
  return (
    <DestinationDialog
      open={open}
      onClose={onClose}
      title="Delete wallet?"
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
        <strong className="text-[#171918]">{wallet.name}</strong> will be removed. Financial history is kept.
      </p>
      {mutation.error && (
        <p role="alert" className="mt-4 rounded-lg bg-[#FFEDE8] px-3 py-2 text-[12px] text-[#C94830]">
          {mutation.error instanceof ApiError ? mutation.error.message : 'Could not delete the wallet.'}
        </p>
      )}
    </DestinationDialog>
  )
}
