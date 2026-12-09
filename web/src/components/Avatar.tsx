import { cn } from '@/lib/cn'

const sizes = {
  sm: 'size-8 text-[0.6875rem]',
  md: 'size-9 text-xs',
  lg: 'size-11 text-sm',
}

export function Avatar({
  name,
  size = 'md',
  className,
}: {
  name: string
  size?: keyof typeof sizes
  className?: string
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')

  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center rounded-full bg-brand-soft font-bold text-brand-strong ring-1 ring-brand/10',
        sizes[size],
        className,
      )}
      aria-hidden="true"
    >
      {initials || '?'}
    </span>
  )
}
