import { cn } from '@/lib/cn'

export function Progress({
  value,
  label,
  className,
  tone = 'brand',
}: {
  value: number
  label?: string
  className?: string
  tone?: 'brand' | 'accent' | 'success'
}) {
  const clamped = Math.min(100, Math.max(0, Math.round(value)))
  const bar = { brand: 'bg-brand', accent: 'bg-accent', success: 'bg-success' }[tone]
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-ink-soft">{label}</span>
          <span className="tabular text-muted">{clamped}%</span>
        </div>
      )}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        aria-label={label ?? 'Progress'}
        className="h-1.5 overflow-hidden rounded-full bg-ink/8"
      >
        <div
          className={cn('h-full rounded-full transition-[width] duration-500', bar)}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  )
}
