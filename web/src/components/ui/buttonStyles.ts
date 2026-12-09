import { cn } from '@/lib/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent'
export type ButtonSize = 'sm' | 'md' | 'lg'

const variants: Record<ButtonVariant, string> = {
  primary:
    'bg-brand text-white shadow-[0_1px_0_rgb(255_255_255/0.12)_inset,0_8px_20px_-12px_rgb(14_92_70/0.8)] hover:bg-brand-strong active:translate-y-px',
  secondary:
    'border border-line-strong bg-surface text-ink shadow-[0_1px_2px_rgb(16_24_21/0.04)] hover:border-brand/40 hover:bg-brand-tint active:translate-y-px',
  ghost: 'text-ink-soft hover:bg-ink/5 hover:text-ink',
  danger: 'bg-danger text-white hover:bg-[#8f1b12] active:translate-y-px',
  accent: 'bg-accent text-ink hover:bg-[#dcab3f] active:translate-y-px',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-8 gap-1.5 rounded-lg px-3 text-xs',
  md: 'h-10 gap-2 rounded-xl px-4 text-sm',
  lg: 'h-12 gap-2.5 rounded-xl px-5 text-[0.9375rem]',
}

/** Shared styling so anchors can look like buttons without nesting them. */
export function buttonClasses({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className,
}: {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
  className?: string
} = {}) {
  return cn(
    'inline-flex select-none items-center justify-center font-semibold tracking-[-0.01em] transition-colors duration-150',
    variants[variant],
    sizes[size],
    fullWidth && 'w-full',
    className,
  )
}
