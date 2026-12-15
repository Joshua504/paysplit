import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Eye, EyeOff, Globe2 } from 'lucide-react'
import { PaysplitMark } from '@/components/Brand'
import { AuthButton, AuthError, AuthField, SplashScreen } from '@/features/auth/ui'
import { DestinationField, DialogButton } from '@/features/destinations/ui'
import { ApiError } from '@/lib/api'
import { adminForgotPassword, adminLogin, adminResetPassword } from './api'
import { useAdminMe } from './useAdminSession'

export function RequireAdminAuth() {
  const { data, isLoading, isError } = useAdminMe()
  const location = useLocation()

  if (isLoading) return <SplashScreen />
  if (isError || !data) {
    return <Navigate to="/admin/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  }
  return <Outlet />
}

export function RequireAdminGuest() {
  const { data, isLoading } = useAdminMe()
  if (isLoading) return <SplashScreen />
  if (data) return <Navigate to="/admin" replace />
  return <Outlet />
}

function AdminAuthFrame({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children: React.ReactNode
}) {
  return (
    <div className="min-h-dvh bg-white p-1.5 sm:p-5">
      <div className="flex min-h-[calc(100dvh-12px)] flex-col overflow-hidden rounded-[22px] border border-[#E4E4E4] bg-white sm:min-h-[calc(100dvh-40px)]">
        <header className="flex h-[72px] shrink-0 items-center border-b border-[#EAEAEA] px-6 sm:px-7">
          <Link to="/" aria-label="Paysplit home" className="inline-flex items-center gap-2.5">
            <PaysplitMark className="size-[26px]" />
            <span className="text-[16px] font-medium tracking-[-0.02em] text-[#171918]">Paysplit</span>
          </Link>
        </header>

        <main className="flex flex-1 items-center justify-center px-4 py-8">
          <section className="w-full max-w-[488px] border-2 border-[#33A7F5] bg-white px-5 py-6 sm:px-[22px] sm:py-[25px]">
            <h1 className="text-center text-[24px] font-semibold leading-tight tracking-[-0.02em] text-[#171918]">
              {title}
            </h1>
            <p className="mt-1.5 text-center text-[13px] leading-relaxed text-[#6F7890]">{subtitle}</p>
            <div className="mt-6">{children}</div>
          </section>
        </main>

        <footer className="flex min-h-[72px] shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-[#EAEAEA] px-6 py-4 text-[12px] sm:px-7">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-[#171918]">Paysplit {new Date().getFullYear()}</span>
            <span className="text-[#A5A5A5] underline underline-offset-2">Terms of Use</span>
            <span className="text-[#A5A5A5] underline underline-offset-2">Privacy Policy</span>
          </div>
          <div className="flex items-center gap-2.5 text-[#171918]">
            <Globe2 className="size-3.5 text-[#8A8D8C]" aria-hidden="true" />
            <span>English</span>
            <span className="text-[#A5A5A5] underline underline-offset-2">United States</span>
          </div>
        </footer>
      </div>
    </div>
  )
}

export function AdminLoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/admin'

  const mutation = useMutation({
    mutationFn: adminLogin,
    onSuccess: (data) => {
      queryClient.setQueryData(['admin-me'], data.admin)
      navigate(from, { replace: true })
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : 'Could not sign in.')
    },
  })

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    mutation.mutate({ email: email.trim(), password })
  }

  return (
    <AdminAuthFrame title="Welcome back!" subtitle="Please enter your details, to log in to your account">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <AuthField
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Enter your email"
          autoComplete="username"
          required
          className="!mt-2 !h-[60px] !rounded-[12px] !px-3.5"
        />
        <label className="block">
          <span className="text-[14px] font-medium text-[#171918]">Password</span>
          <span className="relative mt-2 block">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="******"
              autoComplete="current-password"
              required
              className="h-[60px] w-full rounded-[12px] border border-[#D9DDE5] bg-white pl-3.5 pr-12 text-[15px] text-[#171918] outline-none transition-colors placeholder:text-[#8A94A8] focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15"
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute inset-y-0 right-0 grid w-11 place-items-center text-[#8A8D8C] hover:text-[#171918]"
            >
              {showPassword ? <EyeOff className="size-[18px]" aria-hidden="true" /> : <Eye className="size-[18px]" aria-hidden="true" />}
            </button>
          </span>
        </label>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[#6F7890]">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              className="size-4 rounded border-[#D9DDE5] accent-[#33A7F5]"
            />
            Remember for 30 days
          </label>
          <Link to="/admin/forgot-password" className="text-[13px] font-medium text-[#33A7F5] hover:underline">
            Forgot password
          </Link>
        </div>

        <AuthError>{error}</AuthError>
        <div className="-mx-5 border-t border-[#EAEAEA] pt-5 sm:-mx-[22px] sm:px-[22px]">
          <AuthButton loading={mutation.isPending} className="!h-[62px] text-[16px] font-medium">
            Confirm
          </AuthButton>
        </div>
      </form>
    </AdminAuthFrame>
  )
}

export function AdminForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: adminForgotPassword,
    onSuccess: () => {
      setError(null)
      setSent(true)
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : 'Could not send reset link.')
    },
  })

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    mutation.mutate(email.trim())
  }

  return (
    <AdminAuthFrame title="Reset admin password" subtitle="Enter your administrator email for a reset link.">
      {sent ? (
        <div className="space-y-4">
          <p className="rounded-xl bg-[#EEF5F0] p-4 text-[13px] text-[#0F9523]">
            If an admin account exists for that email, a reset link is on its way.
          </p>
          <Link to="/admin/login" className="block text-center text-[13px] font-medium text-[#33A7F5] hover:underline">
            Back to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <DestinationField
            label="Admin email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          {error && <p className="text-[13px] text-[#E65D48]">{error}</p>}
          <DialogButton type="submit" className="w-full" disabled={mutation.isPending}>
            {mutation.isPending ? 'Sending…' : 'Send reset link'}
          </DialogButton>
          <div className="text-center">
            <Link to="/admin/login" className="text-[13px] text-[#6F7472] hover:text-[#171918]">
              Back to sign in
            </Link>
          </div>
        </form>
      )}
    </AdminAuthFrame>
  )
}

export function AdminResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()

  const mutation = useMutation({
    mutationFn: adminResetPassword,
    onSuccess: () => {
      navigate('/admin/login', { replace: true })
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : 'Could not reset password.')
    },
  })

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!token) {
      setError('Reset token is missing from the URL.')
      return
    }
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    mutation.mutate({ token, password, password_confirmation: confirm })
  }

  return (
    <AdminAuthFrame title="Choose a new password" subtitle="All active admin sessions will be revoked on reset.">
      <form onSubmit={onSubmit} className="space-y-4">
        <DestinationField
          label="New password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <DestinationField
          label="Confirm password"
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
        />
        {error && <p className="text-[13px] text-[#E65D48]">{error}</p>}
        <DialogButton type="submit" className="w-full" disabled={mutation.isPending}>
          {mutation.isPending ? 'Updating…' : 'Reset password'}
        </DialogButton>
      </form>
    </AdminAuthFrame>
  )
}
