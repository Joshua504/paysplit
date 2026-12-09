import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError } from '@/lib/api'
import { submitIdentity } from '@/features/auth/api'
import { meQueryKey, useMe } from '@/features/auth/useSession'
import { AuthButton, AuthError } from '@/features/auth/ui'
import { KYCFrame } from './KYCLayout'

type Method = 'bvn' | 'nin'

export function IdentityPage() {
  const { data: user } = useMe()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [method, setMethod] = useState<Method>('bvn')
  const [identifier, setIdentifier] = useState('')
  const [localError, setLocalError] = useState('')

  const mutation = useMutation({
    mutationFn: () => submitIdentity({ method, identifier: identifier.replace(/\s/g, '') }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meQueryKey })
      queryClient.invalidateQueries({ queryKey: ['kyc-status'] })
      navigate('/onboarding/liveness')
    },
  })

  const apiError = mutation.error instanceof ApiError ? mutation.error : null
  const phoneMissing = user?.phone == null

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const digits = identifier.replace(/\D/g, '')
    if (digits.length !== 11) {
      setLocalError('Enter the 11-digit number.')
      return
    }
    setLocalError('')
    mutation.mutate()
  }

  return (
    <KYCFrame
      step={1}
      previous="/onboarding/profile"
      skip="/onboarding/liveness"
      title="Select Verification Region"
      description="Provide government identification credentials corresponding to your country."
    >
      {phoneMissing ? (
        <div className="space-y-4">
          <AuthError>Add your phone number before verifying your identity.</AuthError>
          <Link to="/onboarding/profile" className="block">
            <AuthButton type="button">Add phone number</AuthButton>
          </Link>
        </div>
      ) : (
        <form className="flex flex-1 flex-col" onSubmit={submit} noValidate>
          <div className="space-y-6">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex cursor-pointer items-start justify-between gap-3 rounded-[10px] border-2 border-[#171918] bg-white px-4 py-3.5">
                <span>
                  <span className="block text-[14px] font-medium text-[#171918]">Nigeria Identity</span>
                  <span className="mt-0.5 block text-[12px] text-[#6F7472]">BVN + NIN</span>
                </span>
                <span className="mt-1 grid size-[18px] place-items-center rounded-full border-2 border-[#171918]">
                  <span className="size-2 rounded-full bg-[#171918]" />
                </span>
              </label>

              <div className="flex cursor-not-allowed items-start justify-between gap-3 rounded-[10px] border border-[#E4E4E4] bg-white px-4 py-3.5 opacity-60">
                <span>
                  <span className="block text-[14px] font-medium text-[#171918]">International ID</span>
                  <span className="mt-0.5 block text-[12px] text-[#6F7472]">
                    Passport / Driver&apos;s License
                  </span>
                </span>
                <span className="mt-1 size-[18px] rounded-full border-2 border-[#D9D9D9]" />
              </div>
            </div>

            <div>
              <p className="text-[14px] font-medium text-[#171918]">
                Select Identity Verification Method <span className="text-[#E65D48]">*</span>
              </p>
              <div className="mt-2.5 inline-flex flex-wrap gap-2 rounded-[10px] bg-[#F4F4F3] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMethod('bvn')
                    setIdentifier('')
                  }}
                  className={
                    method === 'bvn'
                      ? 'rounded-[8px] border border-[#E4E4E4] bg-white px-4 py-2 text-[13px] font-medium text-[#171918] shadow-sm'
                      : 'rounded-[8px] px-4 py-2 text-[13px] text-[#6F7472] hover:text-[#171918]'
                  }
                >
                  Bank Verification Number (BVN)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMethod('nin')
                    setIdentifier('')
                  }}
                  className={
                    method === 'nin'
                      ? 'rounded-[8px] border border-[#E4E4E4] bg-white px-4 py-2 text-[13px] font-medium text-[#171918] shadow-sm'
                      : 'rounded-[8px] px-4 py-2 text-[13px] text-[#6F7472] hover:text-[#171918]'
                  }
                >
                  National ID (NIN)
                </button>
              </div>
            </div>

            <div>
              <input
                value={identifier}
                onChange={(event) => {
                  setIdentifier(event.target.value.replace(/[^\d\s]/g, '').slice(0, 11))
                  setLocalError('')
                }}
                inputMode="numeric"
                placeholder="e.g., 22234918239"
                aria-label={method === 'bvn' ? 'BVN' : 'NIN'}
                className="h-[50px] w-full rounded-[10px] border border-[#D9D9D9] bg-white px-4 text-[15px] text-[#171918] outline-none placeholder:text-[#A0A5A3] focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15"
              />
              <p className="mt-2.5 text-[12px] leading-relaxed text-[#6F7472]">
                {method === 'bvn'
                  ? 'Dial *565*0# on your registered mobile number to check BVN. Your identifier is strictly encrypted and transmitted via secure TLS to the approved verification provider. It is never logged in plaintext.'
                  : 'Dial *346# on your registered mobile number to check NIN. Your identifier is strictly encrypted and transmitted via secure TLS to the approved verification provider. It is never logged in plaintext.'}
              </p>
            </div>

            <AuthError>{localError ? null : apiError?.message}</AuthError>
            {localError && <AuthError>{localError}</AuthError>}
          </div>

          <AuthButton className="mt-auto" loading={mutation.isPending}>
            {method === 'bvn' ? 'Verify BVN' : 'Verify NIN'}
          </AuthButton>
        </form>
      )}
    </KYCFrame>
  )
}
