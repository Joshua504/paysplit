import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, LoaderCircle } from 'lucide-react'
import { ApiError } from '@/lib/api'
import {
  createBeneficiary,
  listBanks,
  lookupAccount,
  updateBeneficiary,
  type Beneficiary,
} from './api'
import { DestinationDialog, DialogButton, DestinationField, DestinationSelect } from './ui'

const categories = [
  ['family', 'Family'],
  ['personal', 'Personal'],
  ['rent', 'Rent'],
  ['utilities', 'Utilities'],
  ['education', 'Education'],
  ['bills', 'Bills'],
  ['other', 'Other'],
] as const

export function BeneficiaryModal({
  open,
  onClose,
  beneficiary,
  onCreateRule,
}: {
  open: boolean
  onClose: () => void
  beneficiary?: Beneficiary | null
  onCreateRule?: (destinationId: string) => void
}) {
  const queryClient = useQueryClient()
  const [bankCode, setBankCode] = useState(beneficiary?.bank_code ?? '')
  const [accountNumber, setAccountNumber] = useState(
    beneficiary?.account_number ?? '',
  )
  const [accountName, setAccountName] = useState(beneficiary?.account_name ?? '')
  const [category, setCategory] = useState(beneficiary?.category ?? 'family')
  const [narration, setNarration] = useState(beneficiary?.narration ?? '')
  const [error, setError] = useState('')
  const [lookupError, setLookupError] = useState('')
  const [lastKey, setLastKey] = useState('')

  const key = `${open}-${beneficiary?.id ?? 'new'}`
  if (key !== lastKey) {
    setLastKey(key)
    setBankCode(beneficiary?.bank_code ?? '')
    setAccountNumber(beneficiary?.account_number?.replace(/\*/g, '') ?? '')
    setAccountName(beneficiary?.account_name ?? '')
    setCategory(beneficiary?.category ?? 'family')
    setNarration(beneficiary?.narration ?? '')
    setError('')
    setLookupError('')
  }

  const banksQuery = useQuery({
    queryKey: ['banks'],
    queryFn: listBanks,
    enabled: open,
    staleTime: 60 * 60 * 1000,
  })

  const lookup = useMutation({
    mutationFn: ({ bank, account }: { bank: string; account: string }) => lookupAccount(bank, account),
    onSuccess: (result) => {
      setAccountName(result.account_name)
      setLookupError('')
    },
    onError: () => {
      setAccountName('')
      setLookupError('We could not resolve this account automatically. Enter the account name below.')
    },
  })

  const runLookup = (nextBank: string, nextAccount: string) => {
    if (nextBank && /^[0-9]{10}$/.test(nextAccount)) {
      lookup.mutate({ bank: nextBank, account: nextAccount })
    }
  }

  const mutation = useMutation({
    mutationFn: async (createRuleAfterSave: boolean) => {
      const saved = beneficiary
        ? await updateBeneficiary(beneficiary.id, {
          name: accountName || beneficiary.name,
          category,
          account_name: accountName,
          narration,
        })
        : await createBeneficiary({
            name: accountName,
            category,
            bank_code: bankCode,
            bank_name: banksQuery.data?.banks.find((item) => item.code === bankCode)?.name ?? '',
            account_number: accountNumber,
            account_name: accountName,
            narration,
          })
      return { saved, createRuleAfterSave }
    },
    onSuccess: ({ saved, createRuleAfterSave }) => {
      queryClient.invalidateQueries({ queryKey: ['beneficiaries'] })
      onClose()
      if (createRuleAfterSave) onCreateRule?.(saved.beneficiary.id)
    },
    onError: (err) => {
      if (err instanceof ApiError) setError(err.fields?.account_number ?? err.message)
      else setError('Could not save the beneficiary.')
    },
  })

  const canSubmit = beneficiary
    ? accountName.trim().length > 0
    : Boolean(bankCode) && /^[0-9]{10}$/.test(accountNumber) && accountName.trim().length > 0

  return (
    <DestinationDialog
      open={open}
      onClose={onClose}
      title={beneficiary ? 'Edit Recipient/Beneficiary' : 'Add Recipient/Beneficiary'}
      footer={
        onCreateRule && !beneficiary ? (
          <>
            <DialogButton variant="secondary" loading={mutation.isPending} disabled={!canSubmit} onClick={() => submit(false)}>
              Save
            </DialogButton>
            <DialogButton loading={mutation.isPending} disabled={!canSubmit} onClick={() => submit(true)}>
              Create Rule
            </DialogButton>
          </>
        ) : (
          <>
            <DialogButton variant="secondary" onClick={onClose}>
              Cancel
            </DialogButton>
            <DialogButton loading={mutation.isPending} disabled={!canSubmit} onClick={() => submit(false)}>
              {beneficiary ? 'Save changes' : 'Save beneficiary'}
            </DialogButton>
          </>
        )
      }
    >
      <div className="space-y-5">
        <DestinationSelect
          label="Bank Name *"
          value={bankCode}
          disabled={Boolean(beneficiary)}
          onChange={(event) => {
            const value = event.target.value
            setBankCode(value)
            setLookupError('')
            runLookup(value, accountNumber)
          }}
        >
          <option value="">{banksQuery.isLoading ? 'Loading banks…' : 'e.g Access bank'}</option>
          {(banksQuery.data?.banks ?? []).map((bank) => (
            <option key={`${bank.code}-${bank.name}`} value={bank.code}>
              {bank.name}
            </option>
          ))}
        </DestinationSelect>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <DestinationField
              label="Account Number (10 Digits)"
              placeholder="e.g 1234567898"
              inputMode="numeric"
              maxLength={10}
              value={accountNumber}
              disabled={Boolean(beneficiary)}
              onChange={(event) => {
                const value = event.target.value.replace(/\D/g, '').slice(0, 10)
                setAccountNumber(value)
                setAccountName('')
                setLookupError('')
                runLookup(bankCode, value)
              }}
            />
            {lookup.isPending && (
              <p className="mt-2 flex items-center gap-1.5 text-[12px] text-[#6F7472]">
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                Resolving account…
              </p>
            )}
            {!lookup.isPending && accountName && (
              <p className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-[#0F9523]">
                {accountName}
                <span className="grid size-4 place-items-center rounded-full bg-[#0F9523] text-white">
                  <Check className="size-2.5" strokeWidth={3} aria-hidden="true" />
                </span>
              </p>
            )}
          </div>

          <DestinationSelect label="Select Category" value={category} onChange={(event) => setCategory(event.target.value)}>
            {categories.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </DestinationSelect>
        </div>

        {lookupError && (
          <>
            <p className="rounded-lg bg-[#FFF6DB] px-3 py-2 text-[12px] text-[#8A5A00]">{lookupError}</p>
            <DestinationField
              label="Account Name"
              placeholder="Enter the name on the account"
              value={accountName}
              onChange={(event) => setAccountName(event.target.value)}
            />
          </>
        )}

        <DestinationField
          label="Payment Narration / Reference Note (optional)"
          placeholder="e.g., payment for rent"
          value={narration}
          onChange={(event) => setNarration(event.target.value)}
        />

        {error && (
          <p role="alert" className="rounded-lg bg-[#FFEDE8] px-3 py-2 text-[12px] text-[#C94830]">
            {error}
          </p>
        )}
      </div>
    </DestinationDialog>
  )

  function submit(createRuleAfterSave: boolean) {
    if (!beneficiary) {
      if (!bankCode) return setError('Choose a bank.')
      if (!/^[0-9]{10}$/.test(accountNumber)) return setError('Enter a 10-digit account number.')
    }
    if (!accountName.trim()) return setError('Enter the account name.')
    setError('')
    mutation.mutate(createRuleAfterSave)
  }
}
