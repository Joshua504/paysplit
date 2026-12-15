import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { formatNairaWhole } from '@/lib/money'
import type { CashFlowDay } from '@/features/records/api'

function shortDate(value: string) {
  const date = new Date(`${value}T00:00:00`)
  return date.toLocaleDateString('en-NG', { month: 'short', day: 'numeric' })
}

export function CashFlowChart({ data }: { data: CashFlowDay[] }) {
  const max = Math.max(1, ...data.map((day) => Math.max(day.in, day.out)))
  const activeIndex = [...data].reverse().findIndex((day) => day.in > 0 || day.out > 0)
  const latestIndex = activeIndex >= 0 ? data.length - 1 - activeIndex : -1
  const latest = activeIndex >= 0 ? data[data.length - 1 - activeIndex] : null
  const latestLabel = latest ? shortDate(latest.date) : 'No activity yet'

  const inPct = (value: number) => (value / max) * 50
  const outPct = (value: number) => (value / max) * 50

  return (
    <div className="mt-6">
      <div className="relative ml-9 h-[280px] sm:h-[298px]">
        {[1, 0.5, 0, -0.5, -1].map((factor) => {
          const top = factor >= 0 ? 50 - inPct(max) * factor : 50 + outPct(max) * -factor
          const label = factor === 0 ? '₦0' : `${factor > 0 ? '' : '-'}₦${Math.round((max * Math.abs(factor)) / 1000)}`
          return (
            <div key={factor} className="absolute inset-x-0" style={{ top: `${top}%` }}>
              <span className="absolute -left-9 -translate-y-1/2 text-[11px] text-[#7C7C7C]">{label}</span>
              <div className={factor === 0 ? 'border-t border-dashed border-ps-gray/80' : 'border-t border-[#F0F0F0]'} />
            </div>
          )
        })}

        <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }}>
          {data.map((day, index) => {
            const top = 50 - inPct(day.in)
            const bottom = 50 + outPct(day.out)
            const hasIn = day.in > 0
            const hasOut = day.out > 0
            return (
              <div key={day.date} className="relative">
                {index > 0 && <span className="absolute inset-y-0 left-0 border-l border-dashed border-ps-line" />}
                <div className="absolute inset-y-0 left-1/2 w-5 -translate-x-1/2 sm:w-[38px]">
                  {hasIn && (
                    <div
                      className={`absolute inset-x-0 rounded-t-[7px] ${index === latestIndex ? 'bg-ps-blue' : 'bg-gradient-to-t from-[#F1F1F1] to-[#EAF6FF]'}`}
                      style={{ top: `${top}%`, height: `${50 - top}%` }}
                    />
                  )}
                  {hasOut && (
                    <div
                      className={`absolute inset-x-0 rounded-b-[7px] ${index === latestIndex ? 'bg-ps-ink' : 'bg-gradient-to-b from-white to-[#F1F1F1]'}`}
                      style={{ top: `${50}%`, height: `${bottom - 50}%` }}
                    />
                  )}
                  {!hasIn && !hasOut && <div className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-ps-line" />}
                </div>
              </div>
            )
          })}
        </div>

        {latest && (
          <div className="absolute left-[calc(54%+16px)] top-[12%] hidden w-[168px] rounded-[14px] border border-ps-line bg-white p-3 shadow-[0_18px_40px_-24px_rgba(23,25,24,0.35)] md:block">
            <p className="text-[13px] text-ps-gray">{latestLabel}</p>
            <div className="mt-4 space-y-3">
              <div className="flex items-center gap-2 text-[14px]">
                <span className="size-2 rounded-full bg-ps-blue" />
                <span className="font-bold text-ps-ink">+{formatNairaWhole(latest.in)}</span>
                <span className="ml-auto flex items-center gap-0.5 text-[12px] font-medium text-ps-green">
                  <ArrowUpRight className="size-3" aria-hidden="true" />
                  In
                </span>
              </div>
              <div className="flex items-center gap-2 text-[14px]">
                <span className="size-2 rounded-full bg-ps-ink" />
                <span className="font-bold text-ps-ink">-{formatNairaWhole(latest.out)}</span>
                <span className="ml-auto flex items-center gap-0.5 text-[12px] font-medium text-ps-red">
                  <ArrowDownRight className="size-3" aria-hidden="true" />
                  Out
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="ml-9 mt-3 grid" style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }}>
        {data.map((day) => (
          <span key={day.date} className="text-center text-[12px] text-ps-gray sm:text-[13px]">
            {shortDate(day.date)}
          </span>
        ))}
      </div>
    </div>
  )
}
