import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link, Outlet } from 'react-router-dom'
import { ArrowLeft, Check, Eye, EyeOff, LoaderCircle } from 'lucide-react'
import { cn } from '@/lib/cn'

/** Centred mobile-first card used by every auth and onboarding screen. */
export function AuthFrame() {
  return (
    <div className="min-h-dvh bg-[#F7F8FA] sm:bg-[radial-gradient(70%_80%_at_50%_0%,#EAF6FF_0%,#F7F8FA_60%)]">
      <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col px-5 py-6 sm:justify-center sm:py-10">
        <div className="flex flex-1 flex-col sm:flex-none sm:rounded-[28px] sm:border sm:border-[#E4E4E4] sm:bg-white sm:p-8 sm:shadow-[0_28px_70px_-40px_rgba(23,25,24,0.35)]">
          <Outlet />
        </div>
      </div>
    </div>
  )
}

export function AuthTopLink({
  text,
  linkText,
  to,
}: {
  text: string
  linkText: string
  to: string
}) {
  return (
    <p className="text-center text-[12px] text-[#555653]">
      {text}{' '}
      <Link to={to} className="font-medium text-[#33A7F5] hover:underline">
        {linkText}
      </Link>
    </p>
  )
}

export function AuthHeading({
  title,
  subtitle,
  centered = true,
}: {
  title: string
  subtitle?: string
  centered?: boolean
}) {
  return (
    <div className={centered ? 'text-center' : ''}>
      <h1 className="text-[22px] font-bold leading-tight tracking-[-0.02em] text-[#171918]">{title}</h1>
      {subtitle && (
        <p className="mt-1.5 text-[12px] leading-relaxed text-[#7C7C7C]">{subtitle}</p>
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
      <span className="text-[12px] font-medium text-[#171918]">{label}</span>
      <input
        aria-invalid={error ? true : undefined}
        className={cn(
          'mt-1.5 h-11 w-full rounded-lg border bg-white px-3.5 text-[13px] text-[#171918] outline-none transition-colors placeholder:text-[#A0A5A3]',
          error
            ? 'border-[#E65D48] focus:border-[#E65D48]'
            : 'border-[#E4E4E4] focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15',
          className,
        )}
        {...props}
      />
      {error ? (
        <span className="mt-1 block text-[11px] text-[#E65D48]">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-[11px] text-[#7C7C7C]">{hint}</span>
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
      <span className="text-[12px] font-medium text-[#171918]">{label}</span>
      <span className="relative mt-1.5 block">
        <input
          type={visible ? 'text' : 'password'}
          aria-invalid={error ? true : undefined}
          className={cn(
            'h-11 w-full rounded-lg border bg-white pl-3.5 pr-11 text-[13px] text-[#171918] outline-none transition-colors placeholder:text-[#A0A5A3]',
            error
              ? 'border-[#E65D48] focus:border-[#E65D48]'
              : 'border-[#E4E4E4] focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15',
          )}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute inset-y-0 right-0 grid w-10 place-items-center text-[#7C7C7C] hover:text-[#171918]"
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </span>
      {error && <span className="mt-1 block text-[11px] text-[#E65D48]">{error}</span>}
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
        'flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#33A7F5] text-[13px] font-semibold text-white transition-colors hover:bg-[#1E9AE8] disabled:pointer-events-none disabled:opacity-60',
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
    <p role="alert" className="rounded-lg bg-[#FFEDE8] px-3 py-2 text-[12px] leading-relaxed text-[#C94830]">
      {children}
    </p>
  )
}

export function BackLink({ to, label = 'Back' }: { to: string; label?: string }) {
  return (
    <Link
      to={to}
      aria-label={label}
      className="grid size-9 place-items-center rounded-lg border border-[#E4E4E4] text-[#171918] transition-colors hover:bg-[#F7F8FA]"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
    </Link>
  )
}

export function StepIndicator({
  steps,
  current,
}: {
  steps: string[]
  current: number
}) {
  return (
    <div className="flex items-center rounded-lg border border-[#E4E4E4] bg-white px-4 py-3">
      {steps.map((step, index) => {
        const done = index < current
        const active = index === current
        return (
          <div key={step} className={cn('flex items-center', index < steps.length - 1 && 'flex-1')}>
            <span
              className={cn(
                'grid size-6 shrink-0 place-items-center rounded-full border text-[10px] font-semibold',
                done && 'border-[#33A7F5] bg-[#33A7F5] text-white',
                active && 'border-[#33A7F5] bg-white text-[#33A7F5]',
                !done && !active && 'border-[#D6D6D6] bg-white text-[#A0A5A3]',
              )}
              aria-label={`${step}${done ? ' complete' : active ? ' current' : ''}`}
            >
              {done ? <Check className="size-3" aria-hidden="true" /> : index + 1}
            </span>
            {index < steps.length - 1 && (
              <span
                className={cn(
                  'mx-2 h-px flex-1',
                  index < current ? 'bg-[#33A7F5]' : 'bg-[#E4E4E4]',
                )}
              />
            )}
          </div>
        )
      })}
    </div>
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
