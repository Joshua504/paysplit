import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError } from '@/lib/api'
import { submitIdentity } from '@/features/auth/api'
import { meQueryKey, useMe } from '@/features/auth/useSession'
import { AuthButton, AuthError, BackLink, StepIndicator } from '@/features/auth/ui'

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

  const phoneMissing = user?.phone == null

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex items-center gap-3">
        <BackLink to="/onboarding/profile" />
        <h1 className="text-[17px] font-semibold text-[#171918]">Profile Verification</h1>
      </div>

      <div className="mt-5">
        <StepIndicator steps={['Profile', 'Identity', 'Liveness']} current={1} />
      </div>

      {phoneMissing ? (
        <div className="mt-7 space-y-4">
          <AuthError>Add your phone number before verifying your identity.</AuthError>
          <Link to="/onboarding/profile" className="block">
            <AuthButton type="button">Add phone number</AuthButton>
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-7">
            <h2 className="text-[18px] font-semibold text-[#171918]">Select Verification Region</h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[#7C7C7C]">
              Provide government identification credentials corresponding to your country.
            </p>
          </div>

          <form className="mt-6 flex flex-1 flex-col gap-4" onSubmit={submit} noValidate>
            <label className="block">
              <span className="text-[12px] font-medium text-[#171918]">Identity Verification Method</span>
              <select
                value="NG"
                disabled
                className="mt-1.5 h-11 w-full rounded-lg border border-[#E4E4E4] bg-white px-3.5 text-[13px] text-[#171918] disabled:opacity-100"
              >
                <option value="NG">Nigerian Identity</option>
              </select>
            </label>

            <label className="block">
              <span className="text-[12px] font-medium text-[#171918]">ID Type</span>
              <select
                value={method}
                onChange={(event) => setMethod(event.target.value as Method)}
                className="mt-1.5 h-11 w-full rounded-lg border border-[#E4E4E4] bg-white px-3.5 text-[13px] text-[#171918] outline-none focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15"
              >
                <option value="bvn">BVN</option>
                <option value="nin">NIN</option>
              </select>
            </label>

            <label className="block">
              <span className="text-[12px] font-medium uppercase text-[#171918]">
                {method === 'bvn' ? 'BVN' : 'NIN'}
              </span>
              <input
                value={identifier}
                onChange={(event) => {
                  setIdentifier(event.target.value.replace(/[^\d\s]/g, '').slice(0, 11))
                  setLocalError('')
                }}
                inputMode="numeric"
                placeholder="e.g. 22234918239"
                className="mt-1.5 h-11 w-full rounded-lg border border-[#E4E4E4] bg-white px-3.5 text-[13px] text-[#171918] outline-none placeholder:text-[#A0A5A3] focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15"
              />
              <span className="mt-1 block text-[11px] text-[#7C7C7C]">
                {method === 'bvn' ? 'Don’t know your BVN? Dial *565*0#' : 'Don’t know your NIN? Dial *346#'}
              </span>
            </label>

            <AuthError>{localError ? null : apiError?.message}</AuthError>
            {localError && <AuthError>{localError}</AuthError>}

            <AuthButton className="mt-auto" loading={mutation.isPending}>Continue</AuthButton>
          </form>
        </>
      )}
    </div>
  )
}
