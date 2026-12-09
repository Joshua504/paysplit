import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { ApiError } from '@/lib/api'
import { updateMe } from '@/features/auth/api'
import { meQueryKey, useMe } from '@/features/auth/useSession'
import { AuthButton, AuthError, BackLink, StepIndicator } from '@/features/auth/ui'

const NIGERIAN_PREFIX = '+234'

export function ProfileBasicsPage() {
  const { data: user } = useMe()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [localPhone, setLocalPhone] = useState(() => {
    const phone = user?.phone ?? ''
    return phone.startsWith(NIGERIAN_PREFIX) ? phone.slice(NIGERIAN_PREFIX.length) : phone
  })
  const [country, setCountry] = useState('NG')
  const [localError, setLocalError] = useState('')

  const mutation = useMutation({
    mutationFn: () => updateMe({ phone: `${NIGERIAN_PREFIX}${localPhone.replace(/\D/g, '')}`, country }),
    onSuccess: ({ user: updated }) => {
      queryClient.setQueryData(meQueryKey, updated)
      queryClient.invalidateQueries({ queryKey: ['kyc-status'] })
      navigate('/onboarding/identity')
    },
  })

  const apiError = mutation.error instanceof ApiError ? mutation.error : null

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const digits = localPhone.replace(/\D/g, '')
    if (digits.length !== 10) {
      setLocalError('Enter a 10-digit Nigerian mobile number.')
      return
    }
    setLocalError('')
    mutation.mutate()
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex items-center gap-3">
        <BackLink to="/onboarding" />
        <h1 className="text-[17px] font-semibold text-[#171918]">Profile Verification</h1>
      </div>

      <div className="mt-5">
        <StepIndicator steps={['Profile', 'Identity', 'Liveness']} current={0} />
      </div>

      <div className="mt-7">
        <h2 className="text-[18px] font-semibold text-[#171918]">Profile Basics</h2>
        <p className="mt-1.5 text-[12px] leading-relaxed text-[#7C7C7C]">
          Select your operating region and default currency for salary processing.
        </p>
      </div>

      <form className="mt-6 flex flex-1 flex-col gap-4" onSubmit={submit} noValidate>
        <label className="block">
          <span className="text-[12px] font-medium text-[#171918]">Mobile Phone Number</span>
          <span className="mt-1.5 flex h-11 overflow-hidden rounded-lg border border-[#E4E4E4] bg-white focus-within:border-[#33A7F5] focus-within:ring-2 focus-within:ring-[#33A7F5]/15">
            <span className="flex items-center gap-1 border-r border-[#E4E4E4] px-3 text-[13px] text-[#171918]">
              {NIGERIAN_PREFIX}
              <span className="text-[9px] text-[#7C7C7C]">▾</span>
            </span>
            <input
              value={localPhone}
              onChange={(event) => {
                setLocalPhone(event.target.value.replace(/[^\d\s]/g, ''))
                setLocalError('')
              }}
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="803 456 7890"
              className="min-w-0 flex-1 bg-transparent px-3 text-[13px] text-[#171918] outline-none placeholder:text-[#A0A5A3]"
            />
          </span>
          {localError && <span className="mt-1 block text-[11px] text-[#E65D48]">{localError}</span>}
        </label>

        <label className="block">
          <span className="text-[12px] font-medium text-[#171918]">Residence Country</span>
          <select
            value={country}
            onChange={(event) => setCountry(event.target.value)}
            className="mt-1.5 h-11 w-full rounded-lg border border-[#E4E4E4] bg-white px-3.5 text-[13px] text-[#171918] outline-none focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15"
          >
            <option value="NG">Nigeria</option>
          </select>
          <span className="mt-1 block text-[11px] text-[#7C7C7C]">PaySplit is available in Nigeria only.</span>
        </label>

        <AuthError>{localError ? null : apiError?.message}</AuthError>

        <AuthButton className="mt-auto" loading={mutation.isPending}>Continue</AuthButton>
      </form>
    </div>
  )
}
