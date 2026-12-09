import { useMutation, useQueryClient } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { ApiError } from '@/lib/api'
import { login } from './api'
import { meQueryKey } from './useSession'
import { AuthButton, AuthError, AuthField, AuthHeading, AuthPasswordField, AuthTopLink } from './ui'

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
  const from =
    typeof (location.state as { from?: unknown } | null)?.from === 'string'
      ? ((location.state as { from: string }).from)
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
          if (field === 'email' || field === 'password') {
            setError(field, { message })
          }
        }
      }
    },
  })

  const apiError = mutation.error instanceof ApiError ? mutation.error : null
  const unverified = apiError?.code === 'email_unverified'

  return (
    <div className="flex flex-1 flex-col">
      <AuthTopLink text="Don't have an account?" linkText="Sign Up" to="/register" />

      <div className="mt-10">
        <AuthHeading title="Welcome back!" subtitle="Enter your details, to log in to your account" />
      </div>

      <form
        className="mt-8 space-y-4"
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
        noValidate
      >
        {resetDone && (
          <p className="rounded-lg bg-[#EAFFED] px-3 py-2 text-[12px] text-[#589E67]">
            Password updated. Sign in with your new password.
          </p>
        )}

        <AuthField
          label="Email"
          id="login-email"
          type="email"
          placeholder="Enter your email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <div>
          <AuthPasswordField
            label="Password"
            placeholder="Enter your password"
            autoComplete="current-password"
            error={errors.password?.message}
            {...register('password')}
          />
          <div className="mt-2 text-right">
            <Link to="/forgot-password" className="text-[12px] font-medium text-[#33A7F5] hover:underline">
              Forgot password
            </Link>
          </div>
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

        <AuthButton loading={mutation.isPending}>Login</AuthButton>
      </form>
    </div>
  )
}
