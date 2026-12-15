import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FileText, Upload } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError } from '@/lib/api'
import { submitIdentity } from '@/features/auth/api'
import { meQueryKey, useMe } from '@/features/auth/useSession'
import { AuthButton, AuthError } from '@/features/auth/ui'
import { KYCFrame } from './KYCLayout'

type Method = 'bvn' | 'nin'
type Region = 'nigeria' | 'international'
type InternationalMethod = 'passport' | 'drivers-license'

export function IdentityPage() {
  const { data: user } = useMe()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const fileRef = useRef<HTMLInputElement>(null)
  const [region, setRegion] = useState<Region>('nigeria')
  const [method, setMethod] = useState<Method>('bvn')
  const [internationalMethod, setInternationalMethod] = useState<InternationalMethod>('passport')
  const [identifier, setIdentifier] = useState('')
  const [documentFile, setDocumentFile] = useState<File | null>(null)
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
    if (region === 'international') {
      setLocalError(
        documentFile
          ? 'International ID verification is not available yet. Choose Nigeria Identity to continue.'
          : 'Upload a PNG or JPG document up to 2 MB to continue.',
      )
      return
    }
    const digits = identifier.replace(/\D/g, '')
    if (digits.length !== 11) {
      setLocalError('Enter the 11-digit number.')
      return
    }
    setLocalError('')
    mutation.mutate()
  }

  const selectDocument = (file?: File) => {
    if (!file) return
    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      setDocumentFile(null)
      setLocalError('Choose a PNG or JPG document.')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setDocumentFile(null)
      setLocalError('The document must be 2 MB or smaller.')
      return
    }
    setDocumentFile(file)
    setLocalError('')
  }

  const chooseRegion = (nextRegion: Region) => {
    setRegion(nextRegion)
    setDocumentFile(null)
    setLocalError('')
    mutation.reset()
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
          <div className="flex flex-1 flex-col space-y-6">
            <div role="radiogroup" aria-label="Identity verification region" className="grid gap-3 sm:grid-cols-2">
              <label
                className={`flex cursor-pointer items-start justify-between gap-3 rounded-[10px] border-2 bg-white px-3 py-3.5 focus-within:ring-2 focus-within:ring-[#33A7F5]/30 ${
                  region === 'nigeria' ? 'border-[#171918]' : 'border-[#E4E4E4]'
                }`}
              >
                <input
                  type="radio"
                  name="identity-region"
                  value="nigeria"
                  checked={region === 'nigeria'}
                  onChange={() => chooseRegion('nigeria')}
                  className="sr-only"
                />
                <span>
                  <span className="block text-[14px] font-medium text-[#171918]">Nigeria Identity</span>
                  <span className="mt-0.5 block text-[12px] text-[#6F7472]">BVN + NIN</span>
                </span>
                <span
                  className={`mt-1 grid size-[18px] place-items-center rounded-full border-2 ${
                    region === 'nigeria' ? 'border-[#171918]' : 'border-[#E4E4E4]'
                  }`}
                >
                  {region === 'nigeria' && <span className="size-2 rounded-full bg-[#171918]" />}
                </span>
              </label>

              <label
                className={`flex cursor-pointer items-start justify-between gap-3 rounded-[10px] border-2 bg-white px-3 py-3.5 focus-within:ring-2 focus-within:ring-[#33A7F5]/30 ${
                  region === 'international' ? 'border-[#171918]' : 'border-[#E4E4E4]'
                }`}
              >
                <input
                  type="radio"
                  name="identity-region"
                  value="international"
                  checked={region === 'international'}
                  onChange={() => chooseRegion('international')}
                  className="sr-only"
                />
                <span>
                  <span className="block text-[14px] font-medium text-[#171918]">International ID</span>
                  <span className="mt-0.5 block text-[12px] text-[#6F7472]">Passport / Driver&apos;s License</span>
                </span>
                <span
                  className={`mt-1 grid size-[18px] place-items-center rounded-full border-2 ${
                    region === 'international' ? 'border-[#171918]' : 'border-[#E4E4E4]'
                  }`}
                >
                  {region === 'international' && <span className="size-2 rounded-full bg-[#171918]" />}
                </span>
              </label>
            </div>

            {region === 'nigeria' ? (
              <>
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
                        setLocalError('')
                        mutation.reset()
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
                        setLocalError('')
                        mutation.reset()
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
              </>
            ) : (
              <>
                <div>
                  <p className="text-[14px] font-medium text-[#171918]">
                    Select Identity Verification Method <span className="text-[#E65D48]">*</span>
                  </p>
                  <div className="mt-2.5 inline-flex flex-wrap gap-1 rounded-[10px] bg-[#F4F4F3] p-1">
                    <button
                      type="button"
                      aria-pressed={internationalMethod === 'passport'}
                      onClick={() => setInternationalMethod('passport')}
                      className={
                        internationalMethod === 'passport'
                          ? 'rounded-[8px] border border-[#E4E4E4] bg-white px-3.5 py-2 text-[13px] font-medium text-[#171918] shadow-sm'
                          : 'rounded-[8px] px-3.5 py-2 text-[13px] text-[#6F7472] hover:text-[#171918]'
                      }
                    >
                      Passport
                    </button>
                    <button
                      type="button"
                      aria-pressed={internationalMethod === 'drivers-license'}
                      onClick={() => setInternationalMethod('drivers-license')}
                      className={
                        internationalMethod === 'drivers-license'
                          ? 'rounded-[8px] border border-[#E4E4E4] bg-white px-3.5 py-2 text-[13px] font-medium text-[#171918] shadow-sm'
                          : 'rounded-[8px] px-3.5 py-2 text-[13px] text-[#6F7472] hover:text-[#171918]'
                      }
                    >
                      Driver&apos;s License
                    </button>
                  </div>
                </div>

                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                  aria-label="Upload identity document"
                  className="sr-only"
                  onChange={(event) => selectDocument(event.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault()
                    selectDocument(event.dataTransfer.files[0])
                  }}
                  className="flex min-h-[126px] w-full flex-col items-center justify-center rounded-[10px] border border-[#D9DEE8] bg-white px-4 py-5 text-center transition-colors hover:border-[#33A7F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]/30"
                >
                  {documentFile ? (
                    <span className="flex items-center gap-2 text-[13px] text-[#243B75]">
                      <FileText className="size-4" aria-hidden="true" />
                      <span className="font-medium">{documentFile.name}</span>
                      <span className="text-[#6F7472]">· Click to replace</span>
                    </span>
                  ) : (
                    <>
                      <span className="mb-2 grid size-10 place-items-center rounded-full bg-[#F7F8FA] text-[#52627C]">
                        <Upload className="size-5" aria-hidden="true" />
                      </span>
                      <span className="text-[13px] text-[#52627C]">
                        <span className="font-semibold text-[#243B75]">Click to upload</span> or drag and drop
                      </span>
                      <span className="mt-1 text-[11px] text-[#52627C]">PNG, JPG (up to 2MB)</span>
                    </>
                  )}
                </button>
              </>
            )}

            <AuthError>{localError || apiError?.message}</AuthError>
          </div>

          <AuthButton className="mt-5" loading={mutation.isPending}>
            {region === 'international'
              ? 'Submit for verification'
              : method === 'bvn'
                ? 'Verify BVN'
                : 'Verify NIN'}
          </AuthButton>
        </form>
      )}
    </KYCFrame>
  )
}
