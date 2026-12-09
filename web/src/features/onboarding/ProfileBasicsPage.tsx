import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { ApiError } from '@/lib/api'
import { updateMe } from '@/features/auth/api'
import { meQueryKey, useMe } from '@/features/auth/useSession'
import { AuthButton, AuthError } from '@/features/auth/ui'
import { KYCFrame } from './KYCLayout'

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
    <KYCFrame
      step={0}
      previous="/onboarding"
      skip="/onboarding/identity"
      title="Profile Basics"
      description="Select your operating region and default currency for salary processing."
    >
      <form className="flex flex-1 flex-col" onSubmit={submit} noValidate>
        <div className="space-y-5">
          <label className="block">
            <span className="text-[14px] font-medium text-[#171918]">Country</span>
            <select
              value={country}
              onChange={(event) => setCountry(event.target.value)}
              className="mt-2 h-[50px] w-full rounded-[10px] border border-[#D9D9D9] bg-white px-4 text-[15px] text-[#171918] outline-none focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15"
            >
              <option value="NG">Nigeria</option>
            </select>
          </label>

          <label className="block">
            <span className="text-[14px] font-medium text-[#171918]">Mobile Phone Number</span>
            <span className="mt-2 flex h-[50px] overflow-hidden rounded-[10px] border border-[#D9D9D9] bg-white focus-within:border-[#33A7F5] focus-within:ring-2 focus-within:ring-[#33A7F5]/15">
              <span className="flex items-center gap-1.5 border-r border-[#D9D9D9] px-4 text-[15px] text-[#171918]">
                {NIGERIAN_PREFIX}
                <span className="text-[9px] text-[#6F7472]">▾</span>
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
                className="min-w-0 flex-1 bg-transparent px-4 text-[15px] text-[#171918] outline-none placeholder:text-[#A0A5A3]"
              />
            </span>
            {localError && <span className="mt-1.5 block text-[12px] text-[#E65D48]">{localError}</span>}
          </label>

          <AuthError>{localError ? null : apiError?.message}</AuthError>
        </div>

        <AuthButton className="mt-auto" loading={mutation.isPending}>
          Continue
        </AuthButton>
      </form>
    </KYCFrame>
  )
}
