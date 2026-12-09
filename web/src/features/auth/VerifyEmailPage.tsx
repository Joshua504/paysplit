import { useEffect, useRef, useState, type ClipboardEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ApiError } from '@/lib/api'
import { resendVerification, verifyEmail } from './api'
import { meQueryKey } from './useSession'
import {
  AuthButton,
  AuthError,
  AuthHeading,
  AuthLogo,
  AuthModal,
  ModalClose,
} from './ui'

export function VerifyEmailPage() {
  const [params] = useSearchParams()
  const email = params.get('email')?.trim() ?? ''
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [code, setCode] = useState<string[]>(Array(6).fill(''))
  const [cooldown, setCooldown] = useState(0)
  const [resendMessage, setResendMessage] = useState('')
  const [localError, setLocalError] = useState('')
  const refs = useRef<Array<HTMLInputElement | null>>([])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  const mutation = useMutation({
    mutationFn: verifyEmail,
    onSuccess: ({ user }) => {
      queryClient.setQueryData(meQueryKey, user)
      navigate('/onboarding', { replace: true })
    },
  })

  const resend = useMutation({
    mutationFn: () => resendVerification(email),
    onSuccess: () => {
      setResendMessage('A new code is on its way.')
      setCooldown(30)
    },
  })

  if (!email) return <Navigate to="/register" replace />

  const apiError = mutation.error instanceof ApiError ? mutation.error : null

  const setDigit = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1)
    const next = [...code]
    next[index] = digit
    setCode(next)
    setLocalError('')
    if (digit && index < 5) refs.current[index + 1]?.focus()
  }

  const handlePaste = (event: ClipboardEvent<HTMLDivElement>) => {
    const digits = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!digits) return
    event.preventDefault()
    const next = Array(6).fill('')
    digits.split('').forEach((digit, index) => {
      next[index] = digit
    })
    setCode(next)
    refs.current[Math.min(digits.length, 5)]?.focus()
  }

  const submit = () => {
    const value = code.join('')
    if (value.length !== 6) {
      setLocalError('Enter the six-digit code.')
      return
    }
    mutation.mutate({ email, code: value })
  }

  return (
    <AuthModal>
      <ModalClose />
      <AuthLogo />
      <AuthHeading
        className="mt-4"
        title="Please check your email"
        subtitle={`We've sent a code to ${email}`}
        size="compact"
      />

      <div className="mt-8" onPaste={handlePaste}>
        <div
          className="mx-auto flex w-full max-w-[370px] justify-between gap-2"
          role="group"
          aria-label="Six-digit verification code"
        >
          {code.map((digit, index) => (
            <input
              key={index}
              ref={(element) => {
                refs.current[index] = element
              }}
              value={digit}
              onChange={(event) => setDigit(index, event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Backspace' && !code[index] && index > 0) {
                  refs.current[index - 1]?.focus()
                }
                if (event.key === 'ArrowLeft' && index > 0) refs.current[index - 1]?.focus()
                if (event.key === 'ArrowRight' && index < 5) refs.current[index + 1]?.focus()
              }}
              inputMode="numeric"
              autoComplete={index === 0 ? 'one-time-code' : 'off'}
              maxLength={1}
              aria-label={`Digit ${index + 1}`}
              className="h-[50px] w-[50px] rounded-[10px] border border-[#D9D9D9] bg-white text-center text-[20px] font-semibold text-[#171918] outline-none focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15"
            />
          ))}
        </div>
      </div>

      <p className="mt-5 text-center text-[13px] text-[#6F7472]">
        Didn&apos;t get a code?{' '}
        {cooldown > 0 ? (
          <span className="font-medium text-[#33A7F5]">Resend in {cooldown}s</span>
        ) : (
          <button
            type="button"
            onClick={() => resend.mutate()}
            disabled={resend.isPending}
            className="font-medium text-[#33A7F5] hover:underline disabled:opacity-60"
          >
            Click to resend
          </button>
        )}
      </p>
      {resendMessage && <p className="mt-1 text-center text-[12px] text-[#589E67]">{resendMessage}</p>}

      <div className="mt-6 space-y-3">
        <AuthError>
          {localError || apiError?.message || (resend.error instanceof ApiError ? resend.error.message : null)}
        </AuthError>
        {apiError?.code === 'already_verified' && (
          <p className="text-center text-[13px]">
            <Link to="/login" className="font-medium text-[#33A7F5] hover:underline">
              Sign in instead
            </Link>
          </p>
        )}
        <AuthButton loading={mutation.isPending} onClick={submit} type="button">
          Verify email
        </AuthButton>
      </div>
    </AuthModal>
  )
}
