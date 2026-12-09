import type { ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/cn'

type Tone = 'info' | 'success' | 'warning' | 'danger'

const tones: Record<Tone, { box: string; icon: ReactNode }> = {
  info: { box: 'border-info/20 bg-info-soft text-info', icon: <Info className="size-4" /> },
  success: {
    box: 'border-success/20 bg-success-soft text-success',
    icon: <CircleCheck className="size-4" />,
  },
  warning: {
    box: 'border-warning/20 bg-warning-soft text-warning',
    icon: <TriangleAlert className="size-4" />,
  },
  danger: {
    box: 'border-danger/20 bg-danger-soft text-danger',
    icon: <CircleAlert className="size-4" />,
  },
}

export function Alert({
  tone = 'info',
  title,
  children,
  className,
}: {
  tone?: Tone
  title?: string
  children: ReactNode
  className?: string
}) {
  const t = tones[tone]
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex gap-3 rounded-xl border px-4 py-3 text-sm', t.box, className)}
    >
      <span className="mt-0.5 shrink-0" aria-hidden="true">
        {t.icon}
      </span>
      <div className="min-w-0 space-y-0.5">
        {title && <p className="font-bold">{title}</p>}
        <div className="text-[0.8125rem] leading-relaxed text-ink-soft">{children}</div>
      </div>
    </div>
  )
}
