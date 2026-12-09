import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { ApiError } from '@/lib/api'
import { login } from './api'
import { meQueryKey } from './useSession'
import {
  AuthButton,
  AuthError,
  AuthField,
  AuthHeading,
  AuthLogo,
  AuthModal,
  AuthPasswordField,
  ModalClose,
} from './ui'

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
})

type FormValues = z.infer<typeof schema>

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const queryClient = useQueryClient()
  const [remember, setRemember] = useState(false)
  const from =
    typeof (location.state as { from?: unknown } | null)?.from === 'string'
      ? (location.state as { from: string }).from
      : '/dashboard'
  const resetDone = params.get('reset') === '1'

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: params.get('email') ?? '', password: '' },
  })

  const mutation = useMutation({
    mutationFn: login,
    onSuccess: ({ user }) => {
      queryClient.setQueryData(meQueryKey, user)
      navigate(from, { replace: true })
    },
    onError: (error) => {
      if (error instanceof ApiError && error.fields) {
        for (const [field, message] of Object.entries(error.fields)) {
          if (field === 'email' || field === 'password') setError(field, { message })
        }
      }
    },
  })

  const apiError = mutation.error instanceof ApiError ? mutation.error : null
  const unverified = apiError?.code === 'email_unverified'

  return (
    <AuthModal>
      <ModalClose />
      <AuthLogo />
      <AuthHeading
        className="mt-4"
        title="Welcome back!"
        subtitle="Please enter your details, to log in to your account"
      />

      <form
        className="mt-7 space-y-4"
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
        noValidate
      >
        {resetDone && (
          <p className="rounded-lg bg-[#EAFFED] px-3 py-2 text-[13px] text-[#589E67]">
            Password updated. Sign in with your new password.
          </p>
        )}

        <AuthField
          label="Email"
          type="email"
          placeholder="Enter your email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <AuthPasswordField
          label="Password"
          placeholder="Enter your password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-[#171918] sm:text-[14px]">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              className="size-4 rounded border-[#D9D9D9] accent-[#33A7F5]"
            />
            Remember for 30 days
          </label>
          <Link to="/forgot-password" className="text-[13px] font-medium text-[#33A7F5] hover:underline sm:text-[14px]">
            Forgot password
          </Link>
        </div>

        <AuthError>
          {unverified ? (
            <>
              Verify your email before signing in.{' '}
              <Link
                to={`/verify-email?email=${encodeURIComponent(mutation.variables?.email ?? '')}`}
                className="font-semibold underline"
              >
                Send a new code
              </Link>
            </>
          ) : apiError ? (
            apiError.message
          ) : null}
        </AuthError>

        <div className="border-t border-[#E4E4E4] pt-6">
          <AuthButton loading={mutation.isPending}>Confirm</AuthButton>
        </div>

        <p className="text-center text-[13px] text-[#6F7472] sm:text-[14px]">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-medium text-[#33A7F5] underline underline-offset-2">
            Create One
          </Link>
        </p>
      </form>
    </AuthModal>
  )
}
