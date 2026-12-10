import { createElement, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRightLeft,
  ChevronRight,
  Pencil,
  PiggyBank,
  Target,
  TrendingDown,
  TrendingUp,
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
  categoryIcon,
  categoryLabels,
  DestinationDialog,
  DialogButton,
  DestinationField,
  formatDateTime,
  StripedProgress,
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
        <section className="rounded-[32px] border border-[#E4E4E4] bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <Link
                to="/wallets"
                aria-label="Back to wallets"
                className="grid size-9 place-items-center rounded-lg border border-[#E4E4E4] text-[#6F7472] hover:bg-[#F9F9F9] hover:text-[#171918]"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
              </Link>
              <span className="grid size-10 place-items-center rounded-[9px] bg-[#EEF5F0] text-[#0F9523]">
                {createElement(categoryIcon(wallet.category), { className: 'size-5', 'aria-hidden': true })}
              </span>
              <div>
                <h2 className="text-[20px] font-medium text-[#171918]">{wallet.name}</h2>
                <p className="text-[13px] text-[#6F7472]">
                  {categoryLabels[wallet.category] ?? wallet.category} · Created {new Date(wallet.created_at).toLocaleDateString('en-NG', { month: 'short', day: 'numeric', year: 'numeric' })}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="flex h-9 items-center gap-1.5 rounded-[10px] border border-[#E4E4E4] bg-white px-3 text-[13px] font-medium text-[#171918] hover:bg-[#F9F9F9]"
              >
                <Pencil className="size-3.5" aria-hidden="true" /> Edit
              </button>
              <button
                type="button"
                onClick={() => setMoveOpen(true)}
                className="flex h-9 items-center gap-1.5 rounded-[10px] border border-[#E4E4E4] bg-white px-3 text-[13px] font-medium text-[#171918] hover:bg-[#F9F9F9]"
              >
                <ArrowRightLeft className="size-3.5" aria-hidden="true" /> Move to salary
              </button>
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="flex h-9 items-center gap-1.5 rounded-[10px] border border-[#E4E4E4] bg-white px-3 text-[13px] font-medium text-[#C94830] hover:bg-[#FFEDE8]"
              >
                <Trash2 className="size-3.5" aria-hidden="true" /> Delete
              </button>
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard icon={<PiggyBank className="size-4" />} label="Wallet Balance" value={formatNairaWhole(wallet.balance)} />
            <MetricCard icon={<Target className="size-4" />} label="Budget Target" value={wallet.target_amount ? formatNairaWhole(wallet.target_amount) : 'No target'} />
            <MetricCard icon={<TrendingUp className="size-4" />} label="Total Allocated" value={formatNairaWhole(wallet.total_allocated)} />
            <MetricCard icon={<TrendingDown className="size-4" />} label="Moved Back" value={formatNairaWhole(wallet.total_moved_back)} />
          </div>

          {wallet.target_amount && (
            <div className="mt-6 rounded-[20px] border border-[#E4E4E4] p-5">
              <div className="flex items-center justify-between text-[13px] text-[#171918]">
                <span>Target progress</span>
                <span className="font-semibold">
                  {Math.min(100, Math.round((wallet.balance / wallet.target_amount) * 100))}%
                </span>
              </div>
              <div className="mt-3">
                <StripedProgress percent={(wallet.balance / wallet.target_amount) * 100} />
              </div>
            </div>
          )}

          <div className="mt-8">
            <h3 className="text-[18px] font-medium text-[#171918]">Linked Rule</h3>
            {wallet.linked_rule ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-[#E4E4E4] p-5">
                <div>
                  <p className="text-[13px] text-[#4F4E55]">Allocation Method/Value</p>
                  <p className="mt-1 text-[18px] font-semibold text-[#121212]">
                    {wallet.linked_rule.method === 'percentage'
                      ? `${wallet.linked_rule.value / 100}%`
                      : formatNairaWhole(wallet.linked_rule.value)}
                  </p>
                  <p className="mt-1 text-[12px] capitalize text-[#727A90]">{wallet.linked_rule.status}</p>
                </div>
                <div className="text-right">
                  <p className="text-[13px] text-[#727A90]">
                    Last Modified: {new Date(wallet.updated_at).toLocaleDateString('en-NG', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </p>
                  <Link
                    to="/rules"
                    className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#E4E4E4] px-3 text-[13px] font-medium text-[#171918] hover:bg-[#F9F9F9]"
                  >
                    Manage rule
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

          <div className="mt-8 rounded-[24px] bg-[#F9F9F9] p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] font-medium text-[#171918]">Wallet Activity</h3>
              <span className="text-[12px] text-[#6F7472]">{activity.length} entries</span>
            </div>
            <div className="mt-4 overflow-x-auto rounded-[16px] bg-white">
              <div className="min-w-[760px]">
                <div className="grid grid-cols-[170px_minmax(0,1fr)_180px_140px] gap-3 border-b border-[#E4E4E4] bg-[#F9F9F9] px-4 py-3 text-[12px] text-[#6F7472]">
                  <span>Reference</span>
                  <span>Description</span>
                  <span>Date</span>
                  <span className="text-right">Amount</span>
                </div>
                {activity.map((item) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-[170px_minmax(0,1fr)_180px_140px] items-center gap-3 border-b border-[#EFEFEF] px-4 py-3.5 text-[13px] last:border-0"
                  >
                    <span className="tabular truncate text-[#555653]">{item.reference}</span>
                    <span className="truncate text-[#171918]">{item.description || '—'}</span>
                    <span className="text-[#555653]">{formatDateTime(item.created_at)}</span>
                    <span className={item.amount < 0 ? 'tabular text-right font-medium text-[#33A7F5]' : 'tabular text-right font-medium text-[#0F9523]'}>
                      {item.amount < 0 ? '-' : '+'}
                      {formatNairaWhole(Math.abs(item.amount))}
                    </span>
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

function MetricCard({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-[20px] border border-[#E4E4E4] p-5">
      <span className="grid size-9 place-items-center rounded-[10px] bg-[#EAF6FF] text-[#33A7F5]">{icon}</span>
      <p className="mt-3 text-[13px] text-[#6F7472]">{label}</p>
      <p className="mt-1 text-[22px] font-semibold tracking-[-0.01em] text-[#171918]">{value}</p>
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
