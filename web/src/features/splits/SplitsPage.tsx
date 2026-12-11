import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowRight, ChevronRight, Layers, Play, RefreshCw } from 'lucide-react'
import { TopNav } from '@/features/dashboard/TopNav'
import { ApiError } from '@/lib/api'
import { formatNairaWhole } from '@/lib/money'
import { cn } from '@/lib/cn'
import {
  authorizeTransfer,
  createSplitRun,
  getSplitRun,
  listSalaryPayments,
  listSplitRuns,
  previewSplitRun,
  resendTransferOtp,
  retryTransfer,
  type RunItem,
  type SalaryPayment,
  type SplitRun,
} from '@/features/destinations/api'
import {
  DestinationDialog,
  DialogButton,
  EmptyPanel,
  formatDateTime,
} from '@/features/destinations/ui'

export function SplitsPage() {
  const queryClient = useQueryClient()
  const [runPayment, setRunPayment] = useState<SalaryPayment | null>(null)
  const [viewRun, setViewRun] = useState<SplitRun | null>(null)

  const paymentsQuery = useQuery({
    queryKey: ['salary-payments'],
    queryFn: async () => (await listSalaryPayments()).salary_payments,
  })
  const runsQuery = useQuery({
    queryKey: ['split-runs'],
    queryFn: async () => (await listSplitRuns()).split_runs,
  })

  const payments = paymentsQuery.data ?? []
  const runs = runsQuery.data ?? []
  const unsplit = payments.filter((payment) => !payment.run)

  return (
    <div className="min-h-dvh bg-[#FBFDFF]">
      <TopNav active="Split Rules" />

      <div className="mx-auto w-full max-w-[1440px] px-5 pt-6">
        <h1 className="text-[26px] font-normal tracking-[-0.01em] text-[#171918]">Splits</h1>
        <p className="mt-1 flex items-center gap-1.5 text-[13px]">
          <Link to="/dashboard" className="font-medium text-[#33A7F5] hover:underline">
            Dashboard
          </Link>
          <span className="text-[#BEC2CC]">/</span>
          <span className="text-[#6F7472]">Splits</span>
        </p>
      </div>

      <div className="mx-auto mt-5 grid w-full max-w-[1440px] gap-5 px-5 pb-12 xl:grid-cols-[minmax(0,1fr)_420px]">
        <section className="rounded-[32px] border border-[#E4E4E4] bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[18px] font-medium text-[#171918]">Split History</h2>
            <Link to="/rules" className="flex items-center gap-1 text-[13px] font-medium text-[#33A7F5] hover:underline">
              Manage rules
              <ChevronRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-4 overflow-x-auto rounded-[16px] bg-[#F9F9F9]">
            <div className="min-w-[860px]">
              <div className="grid grid-cols-[190px_130px_130px_150px_120px_120px_40px] items-center gap-3 border-b border-[#E4E4E4] px-4 py-3 text-[12px] text-[#6F7472]">
                <span>Salary received</span>
                <span>Trigger</span>
                <span>Status</span>
                <span>Allocated</span>
                <span>Items</span>
                <span>Date</span>
                <span aria-hidden="true" />
              </div>

              {runs.map((run) => (
                <button
                  key={run.id}
                  type="button"
                  onClick={() => setViewRun(run)}
                  className="grid w-full grid-cols-[190px_130px_130px_150px_120px_120px_40px] items-center gap-3 border-b border-[#EFEFEF] bg-white px-4 py-3.5 text-left text-[13px] transition-colors last:border-0 hover:bg-[#FBFDFF]"
                >
                  <span className="min-w-0">
                    <span className="block font-medium text-[#171918]">{formatNairaWhole(run.salary_payment.amount)}</span>
                    <span className="block truncate text-[11px] text-[#6F7472]">
                      {run.salary_payment.sender_name ?? run.salary_payment.provider_reference}
                    </span>
                  </span>
                  <span className="capitalize text-[#171918]">{run.trigger}</span>
                  <span>
                    <RunStatus status={run.status} />
                  </span>
                  <span className="font-medium text-[#171918]">{formatNairaWhole(run.allocated_total)}</span>
                  <span className="text-[#171918]">{run.items.length}</span>
                  <span className="whitespace-nowrap text-[#6F7472]">{formatDateTime(run.created_at)}</span>
                  <ChevronRight className="size-4 text-[#6F7472]" aria-hidden="true" />
                </button>
              ))}

              {!runsQuery.isLoading && runs.length === 0 && (
                <div className="p-4">
                  <EmptyPanel
                    icon={<Layers className="size-5" />}
                    title="No split runs yet"
                    description="A run is created automatically when salary lands, or manually with Run Now."
                    action={
                      <Link
                        to="/rules"
                        className="flex h-10 items-center gap-1.5 rounded-[10px] bg-[#33A7F5] px-4 text-[14px] font-medium text-white hover:bg-[#1E9AE8]"
                      >
                        Set up rules
                      </Link>
                    }
                  />
                </div>
              )}
            </div>
          </div>

          <p className="mt-4 text-[12px] text-[#6F7472]">Showing {runs.length} split runs</p>
        </section>

        <section className="h-fit rounded-[24px] border border-[#E4E4E4] bg-white p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[18px] font-medium text-[#171918]">Run Now</h2>
            <button
              type="button"
              onClick={() => queryClient.invalidateQueries({ queryKey: ['salary-payments'] })}
              aria-label="Refresh salary payments"
              className="text-[#6F7472] hover:text-[#171918]"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1 text-[12px] leading-relaxed text-[#6F7472]">
            Salary that arrived without a run can be split with a preview first.
          </p>

          <div className="mt-4 space-y-2.5">
            {unsplit.slice(0, 5).map((payment) => (
              <div key={payment.id} className="rounded-[14px] border border-[#E4E4E4] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[16px] font-semibold text-[#171918]">{formatNairaWhole(payment.amount)}</p>
                    <p className="mt-0.5 truncate text-[11px] text-[#6F7472]">
                      {payment.sender_name ?? 'Salary received'} · {formatDateTime(payment.paid_at)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRunPayment(payment)}
                    className="flex h-9 shrink-0 items-center gap-1.5 rounded-[9px] bg-[#33A7F5] px-3 text-[13px] font-medium text-white hover:bg-[#1E9AE8]"
                  >
                    <Play className="size-3.5" aria-hidden="true" />
                    Run now
                  </button>
                </div>
              </div>
            ))}

            {!paymentsQuery.isLoading && unsplit.length === 0 && (
              <div className="rounded-[14px] border border-dashed border-[#D0D5DD] p-5 text-center text-[12px] text-[#6F7472]">
                Every salary has been split. New salary will appear here if no rule was active when it landed.
              </div>
            )}
          </div>

          <Link
            to="/rules"
            className="mt-4 flex items-center justify-between rounded-[12px] bg-[#F9F9F9] px-4 py-3 text-[13px] font-medium text-[#171918] hover:bg-[#F4F4F3]"
          >
            Review active rules
            <ArrowRight className="size-4 text-[#6F7472]" aria-hidden="true" />
          </Link>
        </section>
      </div>

      {runPayment && (
        <RunNowDialog
          payment={runPayment}
          onClose={() => setRunPayment(null)}
          onCreated={(run) => {
            queryClient.invalidateQueries({ queryKey: ['split-runs'] })
            queryClient.invalidateQueries({ queryKey: ['salary-payments'] })
            queryClient.invalidateQueries({ queryKey: ['wallets'] })
            setRunPayment(null)
            setViewRun(run)
          }}
        />
      )}

      {viewRun && <RunDetailDialog run={viewRun} onClose={() => setViewRun(null)} />}
    </div>
  )
}

function RunNowDialog({
  payment,
  onClose,
  onCreated,
}: {
  payment: SalaryPayment
  onClose: () => void
  onCreated: (run: SplitRun) => void
}) {
  const previewQuery = useQuery({
    queryKey: ['run-preview', payment.id],
    queryFn: () => previewSplitRun(payment.id),
  })
  const [error, setError] = useState('')
  const mutation = useMutation({
    mutationFn: () => createSplitRun(payment.id),
    onSuccess: (result) => onCreated(result.split_run),
    onError: (err) =>
      setError(err instanceof ApiError ? (Object.values(err.fields ?? {})[0] ?? err.message) : (err as Error).message),
  })

  const preview = previewQuery.data

  return (
    <DestinationDialog
      open
      onClose={onClose}
      title="Run salary split"
      footer={
        <>
          <DialogButton variant="secondary" onClick={onClose}>
            Cancel
          </DialogButton>
          <DialogButton
            loading={mutation.isPending}
            disabled={!preview || preview.allocated <= 0 || Boolean(preview.run)}
            onClick={() => {
              setError('')
              mutation.mutate()
            }}
          >
            Confirm &amp; run
          </DialogButton>
        </>
      }
    >
      {previewQuery.isLoading && <p className="py-8 text-center text-[13px] text-[#6F7472]">Calculating preview…</p>}
      {previewQuery.isError && (
        <p className="rounded-lg bg-[#FFEDE8] px-3 py-2 text-[12px] text-[#C94830]">Could not build the preview.</p>
      )}

      {preview && (
        <div className="space-y-5">
          <div className="flex items-center justify-between rounded-[12px] bg-[#F9F9F9] px-4 py-3">
            <div>
              <p className="text-[12px] text-[#6F7472]">Salary</p>
              <p className="text-[20px] font-semibold text-[#171918]">{formatNairaWhole(preview.amount)}</p>
            </div>
            <div className="text-right">
              <p className="text-[12px] text-[#6F7472]">Allocating</p>
              <p className="text-[20px] font-semibold text-[#33A7F5]">{formatNairaWhole(preview.allocated)}</p>
              <p className="text-[11px] text-[#6F7472]">{formatNairaWhole(preview.remaining)} stays in salary</p>
            </div>
          </div>

          {preview.run ? (
            <p className="rounded-lg bg-[#FFF6DB] px-3 py-2 text-[12px] text-[#8A5A00]">
              This salary already has a split run.
            </p>
          ) : (
            <div className="overflow-hidden rounded-[12px] border border-[#EAECF0]">
              <div className="grid grid-cols-[minmax(0,1.3fr)_90px_110px_100px] gap-3 bg-[#F9F9F9] px-3 py-2 text-[11px] text-[#6F7472]">
                <span>Destination</span>
                <span>Method</span>
                <span className="text-right">Requested</span>
                <span className="text-right">Allocated</span>
              </div>
              {preview.items.map((item) => (
                <div
                  key={item.rule_id}
                  className="grid grid-cols-[minmax(0,1.3fr)_90px_110px_100px] items-center gap-3 border-t border-[#EFEFEF] px-3 py-2.5 text-[12px]"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-[#171918]">{item.destination_name}</span>
                    <span className="block text-[10px] capitalize text-[#6F7472]">{item.destination_type}</span>
                  </span>
                  <span className="text-[#171918]">
                    {item.method === 'percentage' ? `${item.value / 100}%` : formatNairaWhole(item.value)}
                  </span>
                  <span className="text-right text-[#171918]">{formatNairaWhole(item.requested)}</span>
                  <span
                    className={cn(
                      'text-right font-medium',
                      item.status === 'skipped' ? 'text-[#C94830]' : 'text-[#0F9523]',
                    )}
                  >
                    {item.status === 'skipped' ? 'Skipped' : formatNairaWhole(item.allocated)}
                  </span>
                </div>
              ))}
              {preview.items.length === 0 && (
                <p className="px-3 py-6 text-center text-[12px] text-[#6F7472]">
                  No active rules. Add a rule before running the split.
                </p>
              )}
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-lg bg-[#FFEDE8] px-3 py-2 text-[12px] text-[#C94830]">
              {error}
            </p>
          )}
        </div>
      )}
    </DestinationDialog>
  )
}

function RunDetailDialog({ run, onClose }: { run: SplitRun; onClose: () => void }) {
  const queryClient = useQueryClient()
  const runQuery = useQuery({
    queryKey: ['split-run', run.id],
    queryFn: async () => (await getSplitRun(run.id)).split_run,
    initialData: run,
  })
  const current = runQuery.data ?? run

  const changed = () => {
    queryClient.invalidateQueries({ queryKey: ['split-run', run.id] })
    queryClient.invalidateQueries({ queryKey: ['split-runs'] })
    queryClient.invalidateQueries({ queryKey: ['salary-payments'] })
    queryClient.invalidateQueries({ queryKey: ['wallets'] })
  }

  return (
    <DestinationDialog
      open
      onClose={onClose}
      title="Split run"
      footer={
        <DialogButton variant="secondary" onClick={onClose}>
          Close
        </DialogButton>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-[#F9F9F9] px-4 py-3">
          <div>
            <p className="text-[12px] text-[#6F7472]">Salary</p>
            <p className="text-[20px] font-semibold text-[#171918]">
              {formatNairaWhole(current.salary_payment.amount)}
            </p>
            <p className="text-[11px] text-[#6F7472]">{formatDateTime(current.salary_payment.paid_at)}</p>
          </div>
          <div className="text-right">
            <RunStatus status={current.status} />
            <p className="mt-2 text-[12px] text-[#6F7472]">
              Allocated {formatNairaWhole(current.allocated_total)} of {formatNairaWhole(current.salary_payment.amount)}
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          {current.items.map((item) => (
            <RunItemRow key={item.id} item={item} onChanged={changed} />
          ))}
        </div>
      </div>
    </DestinationDialog>
  )
}

function RunItemRow({ item, onChanged }: { item: RunItem; onChanged: () => void }) {
  const [otpOpen, setOtpOpen] = useState(false)
  const [otp, setOtp] = useState('')
  const [error, setError] = useState('')
  const [resent, setResent] = useState(false)

  const authorize = useMutation({
    mutationFn: () => authorizeTransfer(item.transfer!.id, otp),
    onSuccess: () => {
      setOtpOpen(false)
      setOtp('')
      onChanged()
    },
    onError: (err) =>
      setError(err instanceof ApiError ? (Object.values(err.fields ?? {})[0] ?? err.message) : (err as Error).message),
  })
  const resend = useMutation({
    mutationFn: () => resendTransferOtp(item.transfer!.id),
    onSuccess: () => setResent(true),
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Could not resend the code.'),
  })
  const retry = useMutation({
    mutationFn: () => retryTransfer(item.transfer!.id),
    onSuccess: () => onChanged(),
    onError: (err) =>
      setError(err instanceof ApiError ? (Object.values(err.fields ?? {})[0] ?? err.message) : (err as Error).message),
  })

  const needsOtp =
    item.transfer?.status === 'processing' && (item.transfer.last_error ?? '').toLowerCase().includes('otp')

  return (
    <div className="rounded-[12px] border border-[#EAECF0] p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[14px] font-medium text-[#171918]">{item.destination_name}</p>
          <p className="mt-0.5 text-[11px] capitalize text-[#6F7472]">
            {item.destination_type} · {item.method === 'percentage' ? `${item.value / 100}%` : formatNairaWhole(item.value)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[14px] font-semibold text-[#171918]">{formatNairaWhole(item.actual_amount)}</p>
          <ItemStatus status={item.status} />
        </div>
      </div>
      {item.reason && <p className="mt-2 text-[11px] text-[#C94830]">{item.reason}</p>}
      {item.transfer && (
        <div className="mt-2 rounded-lg bg-[#F9F9F9] px-2.5 py-2 text-[11px] text-[#6F7472]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="truncate">Transfer · {item.transfer.reference}</span>
            <span className="flex items-center gap-1.5">
              <TransferStatus status={item.transfer.status} />
              {item.transfer.last_error && <span className="max-w-[180px] truncate">{item.transfer.last_error}</span>}
            </span>
          </div>

          {(item.transfer.status === 'failed' || item.transfer.status === 'reversed') && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#EAECF0] pt-2">
              <span className="text-[#C94830]">Payout failed — funds returned to your salary.</span>
              <button
                type="button"
                onClick={() => retry.mutate()}
                disabled={retry.isPending}
                className="font-semibold text-[#33A7F5] hover:underline disabled:opacity-50"
              >
                {retry.isPending ? 'Retrying…' : 'Retry payout'}
              </button>
            </div>
          )}

          {needsOtp && (
            <div className="mt-2 border-t border-[#EAECF0] pt-2">
              {!otpOpen ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[#8A5A00]">Monnify needs an OTP to finish this payout.</span>
                  <button
                    type="button"
                    onClick={() => setOtpOpen(true)}
                    className="font-semibold text-[#33A7F5] hover:underline"
                  >
                    Authorize payout
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(event) => {
                    event.preventDefault()
                    setError('')
                    authorize.mutate()
                  }}
                  className="space-y-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={otp}
                      onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 8))}
                      inputMode="numeric"
                      placeholder="Enter OTP"
                      aria-label="Monnify OTP"
                      className="h-9 w-32 rounded-lg border border-[#D0D5DD] bg-white px-3 text-[13px] text-[#171918] outline-none focus:border-[#33A7F5]"
                    />
                    <button
                      type="submit"
                      disabled={authorize.isPending || otp.length < 4}
                      className="h-9 rounded-lg bg-[#33A7F5] px-3 text-[12px] font-medium text-white hover:bg-[#1E9AE8] disabled:opacity-50"
                    >
                      {authorize.isPending ? 'Authorizing…' : 'Authorize'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setError('')
                        setResent(false)
                        resend.mutate()
                      }}
                      disabled={resend.isPending}
                      className="text-[11px] font-medium text-[#33A7F5] hover:underline disabled:opacity-50"
                    >
                      {resend.isPending ? 'Sending…' : 'Resend code'}
                    </button>
                  </div>
                  {resent && <p className="text-[#0F7A22]">A new code was sent to the Monnify account email.</p>}
                  {error && <p className="text-[#C94830]">{error}</p>}
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function RunStatus({ status }: { status: SplitRun['status'] }) {
  const styles: Record<SplitRun['status'], string> = {
    pending: 'bg-[#EAF6FF] text-[#1E7DB5]',
    successful: 'bg-[#EAFFED] text-[#0F7A22]',
    partially_completed: 'bg-[#FFF6DB] text-[#8A5A00]',
    failed: 'bg-[#FFEDE8] text-[#C94830]',
  }
  const labels: Record<SplitRun['status'], string> = {
    pending: 'Pending',
    successful: 'Successful',
    partially_completed: 'Partial',
    failed: 'Failed',
  }
  return (
    <span className={cn('inline-flex rounded-full px-2.5 py-1 text-[10px] font-medium', styles[status])}>
      {labels[status]}
    </span>
  )
}

function ItemStatus({ status }: { status: RunItem['status'] }) {
  const styles: Record<RunItem['status'], string> = {
    pending: 'text-[#1E7DB5]',
    succeeded: 'text-[#0F7A22]',
    skipped: 'text-[#8A5A00]',
    failed: 'text-[#C94830]',
  }
  return <span className={cn('text-[10px] font-medium capitalize', styles[status])}>{status}</span>
}

function TransferStatus({ status }: { status: NonNullable<RunItem['transfer']>['status'] }) {
  const styles: Record<string, string> = {
    queued: 'bg-[#F4F4F3] text-[#6F7472]',
    processing: 'bg-[#EAF6FF] text-[#1E7DB5]',
    successful: 'bg-[#EAFFED] text-[#0F7A22]',
    failed: 'bg-[#FFEDE8] text-[#C94830]',
    reversed: 'bg-[#F0E5FF] text-[#7A3DD1]',
  }
  return <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-medium capitalize', styles[status])}>{status}</span>
}
