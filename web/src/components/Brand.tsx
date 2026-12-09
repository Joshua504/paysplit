import { cn } from '@/lib/cn'

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-[0.7rem] bg-brand shadow-[0_6px_16px_-10px_rgb(14_92_70/0.9)]',
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="size-6">
        <path d="M18 20h12v24H18z" fill="#f5f3ec" />
        <path d="M34 20h12v10H34z" fill="#e7b54a" />
        <path d="M34 34h12v10H34z" fill="#f5f3ec" opacity=".7" />
      </svg>
    </span>
  )
}

export function Brand({ compact, className }: { compact?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <BrandMark />
      {!compact && (
        <span className="text-[1.05rem] font-extrabold tracking-[-0.035em] text-ink">
          Pay<span className="text-brand">Split</span>
        </span>
      )}
    </span>
  )
}


/** The blue Paysplit mark used by the auth and dashboard designs. */
export function PaysplitMark({
  className,
  tone = 'blue',
}: {
  className?: string
  tone?: 'blue' | 'black'
}) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-6', className)} aria-hidden="true">
      <path
        d="M10 1.5h12l8.5 8.5v12L22 30.5H10L1.5 22V10z"
        fill={tone === 'black' ? '#171918' : '#33A7F5'}
      />
      <path d="M2 30L30 2" stroke="white" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  )
}
