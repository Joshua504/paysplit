import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link, Outlet } from 'react-router-dom'
import { Eye, EyeOff, LoaderCircle, X } from 'lucide-react'
import { PaysplitMark } from '@/components/Brand'
import { cn } from '@/lib/cn'

/** Dark marketing backdrop with the authentication modal centred over it. */
export function AuthBackdrop() {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#071019]">
      <img
        src="/auth-bg.png"
        alt=""
        className="pointer-events-none absolute inset-0 hidden h-full w-full object-cover md:block"
      />
      <div className="pointer-events-none absolute inset-0 bg-[#071019]/20" />
      <div className="relative flex min-h-dvh items-center justify-center px-4 py-8 sm:px-6">
        <Outlet />
      </div>
    </div>
  )
}

export function AuthModal({
  children,
  size = 'default',
  className,
}: {
  children: ReactNode
  size?: 'default' | 'success'
  className?: string
}) {
  return (
    <div
      className={cn(
        'relative w-full rounded-[24px] bg-white px-6 py-7 shadow-[0_32px_90px_-30px_rgba(0,0,0,0.65)] sm:px-10 sm:py-8',
        size === 'default' ? 'max-w-[540px]' : 'max-w-[803px]',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function ModalClose({ to = '/login' }: { to?: string }) {
  return (
    <Link
      to={to}
      aria-label="Close"
      className="absolute right-5 top-5 grid size-8 place-items-center rounded-lg text-[#555653] transition-colors hover:bg-[#F4F4F3] hover:text-[#171918] sm:right-6 sm:top-6"
    >
      <X className="size-5" aria-hidden="true" />
    </Link>
  )
}

export function AuthLogo({ className }: { className?: string }) {
  return <PaysplitMark tone="black" className={cn('mx-auto size-11', className)} />
}

export function AuthHeading({
  title,
  subtitle,
  className,
  size = 'default',
}: {
  title: string
  subtitle?: string
  className?: string
  size?: 'default' | 'compact'
}) {
  return (
    <div className={cn('text-center', className)}>
      <h1
        className={cn(
          'font-bold leading-tight tracking-[-0.02em] text-[#171918]',
          size === 'compact' ? 'text-[22px] sm:text-[24px]' : 'text-[27px] sm:text-[32px]',
        )}
      >
        {title}
      </h1>
      {subtitle && (
        <p className="mx-auto mt-2 max-w-[430px] text-[14px] leading-relaxed text-[#6F7472] sm:text-[15px]">
          {subtitle}
        </p>
      )}
    </div>
  )
}

export function AuthField({
  label,
  error,
  hint,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string
  error?: string
  hint?: string
}) {
  return (
    <label className="block">
      <span className="text-[14px] font-medium text-[#171918] sm:text-[15px]">{label}</span>
      <input
        aria-invalid={error ? true : undefined}
        className={cn(
          'mt-2 h-[52px] w-full rounded-xl border bg-white px-4 text-[15px] text-[#171918] outline-none transition-colors placeholder:text-[#A0A5A3]',
          error
            ? 'border-[#E65D48] focus:border-[#E65D48]'
            : 'border-[#D9D9D9] focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15',
          className,
        )}
        {...props}
      />
      {error ? (
        <span className="mt-1 block text-[12px] text-[#E65D48]">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-[12px] text-[#6F7472]">{hint}</span>
      ) : null}
    </label>
  )
}

export function AuthPasswordField({
  label,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  const [visible, setVisible] = useState(false)
  return (
    <label className="block">
      <span className="text-[14px] font-medium text-[#171918] sm:text-[15px]">{label}</span>
      <span className="relative mt-2 block">
        <input
          type={visible ? 'text' : 'password'}
          aria-invalid={error ? true : undefined}
          className={cn(
            'h-[52px] w-full rounded-xl border bg-white pl-4 pr-12 text-[15px] text-[#171918] outline-none transition-colors placeholder:text-[#A0A5A3]',
            error
              ? 'border-[#E65D48] focus:border-[#E65D48]'
              : 'border-[#D9D9D9] focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15',
          )}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center text-[#6F7472] hover:text-[#171918]"
        >
          {visible ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
        </button>
      </span>
      {error && <span className="mt-1 block text-[12px] text-[#E65D48]">{error}</span>}
    </label>
  )
}

export function AuthButton({
  loading,
  children,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return (
    <button
      type={props.type ?? 'submit'}
      disabled={props.disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'flex h-[54px] w-full items-center justify-center gap-2 rounded-xl bg-[#33A7F5] text-[15px] font-semibold text-white transition-colors hover:bg-[#1E9AE8] disabled:pointer-events-none disabled:opacity-60',
        className,
      )}
      {...props}
    >
      {loading && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  )
}

export function AuthError({ children }: { children?: ReactNode }) {
  if (!children) return null
  return (
    <p role="alert" className="rounded-lg bg-[#FFEDE8] px-3 py-2 text-[13px] leading-relaxed text-[#C94830]">
      {children}
    </p>
  )
}

export function SplashScreen() {
  return (
    <div className="grid min-h-dvh place-items-center bg-[#33A7F5]">
      <div className="flex flex-col items-center gap-4">
        <svg viewBox="0 0 64 64" className="size-20" aria-hidden="true">
          <path d="M20 3h24l17 17v24L44 61H20L3 44V20z" fill="white" />
          <path d="M4 60L60 4" stroke="#33A7F5" strokeWidth="5.2" strokeLinecap="round" />
        </svg>
        <span className="text-[22px] font-bold tracking-[-0.03em] text-white">Paysplit</span>
      </div>
    </div>
  )
}
