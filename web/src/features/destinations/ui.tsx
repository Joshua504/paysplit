/* eslint-disable react-refresh/only-export-components */
import { createElement, useEffect, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import {
  GraduationCap,
  HeartPulse,
  Home,
  Plane,
  Receipt,
  Shield,
  TrendingUp,
  Wallet as WalletIcon,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/cn'
import { formatNairaWhole } from '@/lib/money'
import type { Accent, Wallet } from './api'

export const accentStyles: Record<Accent, { card: string; icon: string }> = {
  green: { card: 'bg-[#EEF5F0]', icon: 'bg-[#0F9523]' },
  orange: { card: 'bg-[#FFEDE8]', icon: 'bg-[#FC4F24]' },
  purple: { card: 'bg-[#F0E5FF]', icon: 'bg-[#8A38F5]' },
  blue: { card: 'bg-[#EAF6FF]', icon: 'bg-[#33A7F5]' },
  gold: { card: 'bg-[#FFF6DB]', icon: 'bg-[#E7B54A]' },
  red: { card: 'bg-[#FDECEB]', icon: 'bg-[#E65D48]' },
}

const categoryIcons: Record<string, LucideIcon> = {
  savings: Shield,
  emergency: HeartPulse,
  rent: Home,
  bills: Receipt,
  education: GraduationCap,
  travel: Plane,
  investment: TrendingUp,
  other: WalletIcon,
}

export function categoryIcon(category: string): LucideIcon {
  return categoryIcons[category] ?? WalletIcon
}

export const categoryLabels: Record<string, string> = {
  savings: 'Savings',
  emergency: 'Emergency',
  rent: 'Rent',
  bills: 'Bills',
  education: 'Education',
  travel: 'Travel',
  investment: 'Investment',
  other: 'Other',
  family: 'Family',
  personal: 'Personal',
  utilities: 'Utilities',
  food: 'Food & Drinks',
}

export function titleCase(value: string) {
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function formatDate(value: string | Date) {
  const date = typeof value === 'string' ? new Date(value) : value
  return date.toLocaleDateString('en-NG', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function formatDateTime(value: string) {
  const date = new Date(value)
  const day = date.toLocaleDateString('en-NG', { month: 'short', day: 'numeric', year: 'numeric' })
  const time = date.toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' })
  return `${day} | ${time}`
}

export function StripedProgress({ percent }: { percent: number }) {
  const pct = Math.min(100, Math.max(0, Math.round(percent)))
  return (
    <div className="relative h-[18px] w-full rounded-full bg-[#E4E4E4]">
      <div
        className="absolute inset-y-0 left-0 rounded-full"
        style={{
          width: `${pct}%`,
          backgroundImage:
            'repeating-linear-gradient(135deg, #171918 0px, #171918 7px, #2B2B2B 7px, #2B2B2B 14px)',
        }}
      />
      <span
        className="absolute top-1/2 size-[22px] -translate-y-1/2 rounded-full border border-black/10 bg-white shadow-[0_2px_6px_rgba(0,0,0,0.25)]"
        style={{ left: `calc(${pct}% - 11px)` }}
        aria-hidden="true"
      />
    </div>
  )
}

export function WalletCard({ wallet }: { wallet: Wallet }) {
  const accent = accentStyles[wallet.accent_color ?? 'green'] ?? accentStyles.green
  const percent = wallet.target_amount ? (wallet.balance / wallet.target_amount) * 100 : 0
  return (
    <div className={cn('flex min-h-[289px] flex-col rounded-[20px] p-[28px]', accent.card)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className={cn('grid size-11 place-items-center rounded-[9px] text-white', accent.icon)}>
            {createElement(categoryIcon(wallet.category), { className: 'size-5', 'aria-hidden': true })}
          </span>
          <div>
            <p className="text-[19px] font-semibold leading-tight text-[#171918]">{wallet.name}</p>
            <p className="mt-0.5 text-[12px] text-[#555653]">{categoryLabels[wallet.category] ?? titleCase(wallet.category)}</p>
          </div>
        </div>
        <p className="tabular text-[26px] font-semibold tracking-[-0.02em] text-[#171918]">
          {formatNairaWhole(wallet.balance)}
        </p>
      </div>

      <div className="mt-auto pt-10">
        <div className="flex items-center justify-between text-[13px] text-[#171918]">
          <span>Target: {wallet.target_amount ? formatNairaWhole(wallet.target_amount) : 'No target'}</span>
          {wallet.target_amount && <span className="font-semibold">{Math.round(percent)}%</span>}
        </div>
        <div className="mt-3">
          {wallet.target_amount ? (
            <StripedProgress percent={percent} />
          ) : (
            <p className="text-[12px] text-[#6F7472]">Save at your own pace</p>
          )}
        </div>
      </div>

      <div className="mt-7 flex items-center justify-between border-t border-black/10 pt-5 text-[12px] text-[#555653]">
        <span>Created: {formatDate(wallet.created_at)}</span>
        <Link to={`/wallets/${wallet.id}`} className="font-medium text-[#171918] hover:underline">
          View wallet →
        </Link>
      </div>
    </div>
  )
}

export function DestinationField({
  label,
  error,
  hint,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }) {
  return (
    <label className="block">
      <span className="text-[14px] font-medium text-[#344054]">{label}</span>
      <input
        aria-invalid={error ? true : undefined}
        className={cn(
          'mt-2 h-[52px] w-full rounded-[10px] border bg-white px-4 text-[15px] text-[#171918] outline-none transition-colors placeholder:text-[#A0A5A3]',
          error ? 'border-[#E65D48]' : 'border-[#D0D5DD] focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15',
          className,
        )}
        {...props}
      />
      {(error || hint) && (
        <span className={cn('mt-1 block text-[12px]', error ? 'text-[#E65D48]' : 'text-[#6F7472]')}>
          {error ?? hint}
        </span>
      )}
    </label>
  )
}

export function DestinationSelect({
  label,
  error,
  children,
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string }) {
  return (
    <label className="block">
      <span className="text-[14px] font-medium text-[#344054]">{label}</span>
      <select
        className={cn(
          'mt-2 h-[52px] w-full rounded-[10px] border border-[#D0D5DD] bg-white px-4 text-[15px] text-[#171918] outline-none focus:border-[#33A7F5] focus:ring-2 focus:ring-[#33A7F5]/15',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      {error && <span className="mt-1 block text-[12px] text-[#E65D48]">{error}</span>}
    </label>
  )
}

export function EmptyPanel({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center rounded-[14px] border border-dashed border-[#D0D5DD] bg-[#FBFDFF] px-6 py-10 text-center">
      <span className="grid size-11 place-items-center rounded-xl bg-[#EAF6FF] text-[#33A7F5]">{icon}</span>
      <p className="mt-3 text-[15px] font-semibold text-[#171918]">{title}</p>
      <p className="mt-1 max-w-sm text-[13px] text-[#6F7472]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function PillTabs<T extends string>({
  value,
  options,
  onChange,
  className,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <div className={cn('inline-flex items-center rounded-[10px] bg-[#F4F4F3] p-1', className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={cn(
            'h-8 rounded-[8px] px-4 text-[13px] transition-colors',
            option.value === value ? 'bg-white font-medium text-[#171918] shadow-sm' : 'text-[#6F7472]',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}


export function DestinationDialog({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      document.body.style.overflow = 'hidden'
    } else if (!open && dialog.open) {
      dialog.close()
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      className="m-auto w-[calc(100vw-2rem)] max-w-[678px] rounded-[20px] border border-[#E4E4E4] bg-white p-0 text-[#171918] shadow-[0_30px_80px_-24px_rgba(0,0,0,0.5)]"
    >
      <div className="relative border-b border-[#EAECF0] px-6 py-6 text-center">
        <h2 className="text-[22px] font-semibold tracking-[-0.01em]">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="absolute right-5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-[#667085] hover:bg-[#F4F4F3] hover:text-[#171918]"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div className="max-h-[70vh] overflow-y-auto px-6 py-6">{children}</div>
      {footer && <div className="flex flex-col gap-4 border-t border-[#EAECF0] px-6 py-6 sm:flex-row">{footer}</div>}
    </dialog>
  )
}

export function DialogButton({
  variant = 'primary',
  loading,
  children,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary'
  loading?: boolean
}) {
  return (
    <button
      type={props.type ?? 'button'}
      disabled={props.disabled || loading}
      className={cn(
        'flex h-[52px] flex-1 items-center justify-center rounded-[10px] text-[15px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-60',
        variant === 'primary'
          ? 'bg-[#33A7F5] text-white hover:bg-[#1E9AE8]'
          : 'border border-[#D0D5DD] bg-white text-[#344054] hover:bg-[#F9FAFB]',
        className,
      )}
      {...props}
    >
      {loading ? 'Please wait…' : children}
    </button>
  )
}
