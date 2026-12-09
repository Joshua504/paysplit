import type { ReactNode } from 'react'
import { Check, Star } from 'lucide-react'
import { cn } from '@/lib/cn'

export function SuccessBurst() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 opacity-70"
      style={{
        backgroundImage:
          'repeating-conic-gradient(from 0deg at 50% 38%, rgba(23,65,93,0.045) 0deg 9deg, transparent 9deg 18deg)',
        maskImage: 'radial-gradient(70% 60% at 50% 38%, black 0%, transparent 80%)',
      }}
    />
  )
}

export function CheckBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'grid size-[72px] place-items-center rounded-full bg-gradient-to-br from-[#17415D] to-[#0F2A3D] shadow-[0_18px_36px_-18px_rgba(23,65,93,0.65)]',
        className,
      )}
    >
      <Check className="size-9 text-white" strokeWidth={3} aria-hidden="true" />
    </span>
  )
}

export function FlowSteps({
  firstComplete,
  secondActive,
  secondTitle = 'Setup Checklist',
  secondSubtitle = 'Income, vaults & rules',
}: {
  firstComplete: boolean
  secondActive: boolean
  secondTitle?: string
  secondSubtitle?: string
}) {
  return (
    <div className="relative space-y-3">
      <span className="absolute left-[22px] top-[46px] h-[42px] border-l border-dashed border-[#CFCFCF]" aria-hidden="true" />
      <div className="flex items-start gap-3 rounded-xl border border-[#E4E4E4] bg-white p-3.5">
        <span
          className={cn(
            'grid size-6 shrink-0 place-items-center rounded-full text-[10px] font-bold',
            firstComplete ? 'bg-[#33A7F5] text-white' : 'bg-[#EAF6FF] text-[#33A7F5]',
          )}
        >
          {firstComplete ? <Check className="size-3" aria-hidden="true" /> : '1'}
        </span>
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[12px] font-semibold text-[#171918]">
            <span className="rounded bg-[#33A7F5] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
              Step 1
            </span>
            {firstComplete ? 'Profile & Identity Verification' : 'Profile & Identity Verification'}
          </p>
          <p className="mt-1 text-[11px] text-[#7C7C7C]">Biometric liveness</p>
        </div>
      </div>

      <div
        className={cn(
          'flex items-start gap-3 rounded-xl border bg-white p-3.5',
          secondActive ? 'border-[#E4E4E4]' : 'border-[#E4E4E4] opacity-70',
        )}
      >
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#F4F4F3] text-[#A0A5A3]">
          <Star className="size-3" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[12px] font-semibold text-[#171918]">
            <span className="rounded bg-[#F4F4F3] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#555653]">
              Step 2
            </span>
            {secondTitle}
          </p>
          <p className="mt-1 text-[11px] text-[#7C7C7C]">{secondSubtitle}</p>
        </div>
      </div>
    </div>
  )
}

export function StepCardBody({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-[#E4E4E4] bg-white p-3.5 text-[12px] text-[#555653]">{children}</div>
}
