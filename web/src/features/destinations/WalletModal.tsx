import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '@/lib/api'
import { parseNairaToKobo, koboToPlain } from '@/lib/money'
import { createWallet, updateWallet, type Accent, type Wallet } from './api'
import { DestinationDialog, DialogButton, DestinationField, DestinationSelect } from './ui'

const categories = [
  ['savings', 'Savings'],
  ['emergency', 'Emergency'],
  ['rent', 'Rent'],
  ['bills', 'Bills'],
  ['education', 'Education'],
  ['travel', 'Travel'],
  ['investment', 'Investment'],
  ['other', 'Other'],
] as const

const accents: { value: Accent; label: string; color: string }[] = [
  { value: 'green', label: 'Green', color: '#0F9523' },
  { value: 'orange', label: 'Orange', color: '#FC4F24' },
  { value: 'purple', label: 'Purple', color: '#8A38F5' },
  { value: 'blue', label: 'Blue', color: '#33A7F5' },
  { value: 'gold', label: 'Gold', color: '#E7B54A' },
  { value: 'red', label: 'Red', color: '#E65D48' },
]

export function WalletModal({
  open,
  onClose,
  wallet,
  onCreateRule,
}: {
  open: boolean
  onClose: () => void
  wallet?: Wallet | null
  onCreateRule?: (destinationId: string) => void
}) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(wallet?.name ?? '')
  const [category, setCategory] = useState(wallet?.category ?? 'savings')
  const [target, setTarget] = useState(
    wallet?.target_amount ? koboToPlain(wallet.target_amount) : '',
  )
  const [noTarget, setNoTarget] = useState(!wallet?.target_amount)
  const [accent, setAccent] = useState<Accent>(wallet?.accent_color ?? 'green')
  const [error, setError] = useState('')

  // Reset fields whenever the dialog opens for a different wallet.
  const [lastKey, setLastKey] = useState('')
  const key = `${open}-${wallet?.id ?? 'new'}`
  if (key !== lastKey) {
    setLastKey(key)
    setName(wallet?.name ?? '')
    setCategory(wallet?.category ?? 'savings')
    setTarget(wallet?.target_amount ? koboToPlain(wallet.target_amount) : '')
    setNoTarget(!wallet?.target_amount)
    setAccent(wallet?.accent_color ?? 'green')
    setError('')
  }

  const mutation = useMutation({
    mutationFn: async (createRuleAfterSave: boolean) => {
      let targetKobo: number | null = null
      if (!noTarget) {
        targetKobo = parseNairaToKobo(target)
        if (targetKobo === null || targetKobo <= 0) {
          throw new Error('Enter a valid target amount or choose “No targeted amount”.')
        }
      }
      const saved = wallet
        ? await updateWallet(wallet.id, {
          name: name.trim(),
          category,
          target_amount: targetKobo ?? undefined,
          clear_target: noTarget,
          accent_color: accent,
        })
        : await createWallet({
            name: name.trim(),
            category,
            target_amount: targetKobo,
            accent_color: accent,
          })
      return { saved, createRuleAfterSave }
    },
    onSuccess: ({ saved, createRuleAfterSave }) => {
      queryClient.invalidateQueries({ queryKey: ['wallets'] })
      onClose()
      if (createRuleAfterSave) onCreateRule?.(saved.wallet.id)
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        setError(err.fields?.name ?? err.fields?.target_amount ?? err.message)
      } else {
        setError(err instanceof Error ? err.message : 'Could not save the wallet.')
      }
    },
  })

  return (
    <DestinationDialog
      open={open}
      onClose={onClose}
      title={wallet ? 'Edit Wallet' : 'Create New Wallet'}
      footer={
        onCreateRule && !wallet ? (
          <>
            <DialogButton variant="secondary" loading={mutation.isPending} onClick={() => submit(false)}>
              Save
            </DialogButton>
            <DialogButton loading={mutation.isPending} onClick={() => submit(true)}>
              Create Rule
            </DialogButton>
          </>
        ) : (
          <>
            <DialogButton variant="secondary" onClick={onClose}>
              Cancel
            </DialogButton>
            <DialogButton loading={mutation.isPending} onClick={() => submit(false)}>
              {wallet ? 'Save changes' : 'Create wallet'}
            </DialogButton>
          </>
        )
      }
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <DestinationField
          label="Wallet Name *"
          placeholder="e.g Children school fees"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={error && !name.trim() ? error : undefined}
        />
        <DestinationSelect label="Select Category" value={category} onChange={(event) => setCategory(event.target.value)}>
          {categories.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </DestinationSelect>

        <div>
          <DestinationField
            label="Budget Target Amount (₦)"
            placeholder="e.g 1,500,000"
            inputMode="decimal"
            value={noTarget ? '' : target}
            disabled={noTarget}
            onChange={(event) => setTarget(event.target.value)}
          />
          <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-[13px] text-[#344054]">
            <input
              type="checkbox"
              checked={noTarget}
              onChange={(event) => setNoTarget(event.target.checked)}
              className="size-4 rounded border-[#D0D5DD] accent-[#33A7F5]"
            />
            No targeted amount
          </label>
        </div>

        <label className="block">
          <span className="text-[14px] font-medium text-[#344054]">Accent Color</span>
          <span className="relative mt-2 block">
            <span
              className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 rounded-full"
              style={{ backgroundColor: accents.find((item) => item.value === accent)?.color }}
            />
            <select
              value={accent}
              onChange={(event) => setAccent(event.target.value as Accent)}
              className="h-[52px] w-full appearance-none rounded-[10px] border border-[#D0D5DD] bg-white pl-12 pr-10 text-[15px] text-[#171918] outline-none focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15"
            >
              {accents.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#667085]">⌄</span>
          </span>
        </label>
      </div>

      {error && name.trim() && (
        <p role="alert" className="mt-4 rounded-lg bg-[#FFEDE8] px-3 py-2 text-[12px] text-[#C94830]">
          {error}
        </p>
      )}
    </DestinationDialog>
  )

  function submit(createRuleAfterSave: boolean) {
    if (!name.trim()) {
      setError('Enter a wallet name.')
      return
    }
    mutation.mutate(createRuleAfterSave)
  }
}
