import { ArrowDownRight, ArrowUpRight } from 'lucide-react'

const MAX = 65
const ZERO = 50

const axis = [65, 45, 25, 0, -25, -45, -65]

const bars = [
  { month: 'Jun 25', positive: 50, negative: 0 },
  { month: 'Jul 25', positive: 0, negative: 55 },
  { month: 'Aug 25', positive: 62, negative: 30 },
  { month: 'Sep 25', positive: 40, negative: 0 },
  { month: 'Oct 25', positive: 55, negative: 20, selected: true },
  { month: 'Nov 25', positive: 5, negative: 40 },
  { month: 'Dec 25', positive: 68, negative: 0 },
  { month: 'Jan 25', positive: 35, negative: 60 },
  { month: 'Feb 25', positive: 0, negative: 35 },
]

function pct(value: number) {
  return (Math.abs(value) / MAX) * 50
}

export function CashFlowChart() {
  return (
    <div className="mt-12">
      <div className="relative ml-9 h-[258px] sm:h-[264px]">
        {axis.map((value) => {
          const top = value >= 0 ? ZERO - pct(value) : ZERO + pct(value)
          return (
            <div key={value} className="absolute inset-x-0" style={{ top: `${top}%` }}>
              <span className="absolute -left-9 -translate-y-1/2 text-[11px] text-[#7C7C7C]">
                {value < 0 ? `-₦${Math.abs(value)}` : `₦${value}`}
              </span>
              <div
                className={
                  value === 0
                    ? 'border-t border-dashed border-ps-gray/80'
                    : 'border-t border-dashed border-ps-line'
                }
              />
            </div>
          )
        })}

        <div className="absolute inset-0 grid grid-cols-9">
          {bars.map((bar, index) => {
            const top = bar.positive > 0 ? ZERO - pct(bar.positive) : ZERO
            const bottom = bar.negative > 0 ? ZERO + pct(bar.negative) : ZERO
            return (
              <div key={bar.month} className="relative">
                {index > 0 && (
                  <span className="absolute inset-y-0 left-0 border-l border-dashed border-ps-line" />
                )}
                <div className="absolute inset-y-0 left-1/2 w-5 -translate-x-1/2 sm:w-[42px]">
                  {bar.selected ? (
                    <>
                      <div
                        className="absolute inset-x-0 rounded-t-[7px] bg-ps-blue"
                        style={{ top: `${top}%`, height: `${ZERO - top}%` }}
                      />
                      <div
                        className="absolute inset-x-0 rounded-b-[7px] bg-ps-ink"
                        style={{ top: `${ZERO}%`, height: `${bottom - ZERO}%` }}
                      />
                    </>
                  ) : (
                    <div
                      className="absolute inset-x-0 rounded-[6px]"
                      style={{
                        top: `${top}%`,
                        height: `${bottom - top}%`,
                        background:
                          'linear-gradient(to bottom, #E4F3FF 0%, rgba(228,243,255,0.55) 45%, #F7F8F6 55%, #F4F4F3 100%)',
                      }}
                    />
                  )}

                  {bar.positive > 0 && (
                    <span
                      className="absolute inset-x-0 h-[2px] rounded-full bg-ps-blue"
                      style={{ top: `${top}%` }}
                    />
                  )}
                  {bar.negative > 0 && (
                    <span
                      className="absolute inset-x-0 h-[2px] rounded-full bg-ps-ink"
                      style={{ top: `${bottom}%` }}
                    />
                  )}
                </div>
              </div>
            )
          })}
        </div>

        <span className="pointer-events-none absolute inset-y-0 left-[54%] border-l border-dashed border-ps-gray/80" />
        <span className="pointer-events-none absolute left-[54%] top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ps-blue bg-white" />

        <div className="absolute left-[calc(54%+16px)] top-[12%] hidden w-[246px] rounded-[14px] border border-ps-line bg-white p-4 shadow-[0_18px_40px_-24px_rgba(23,25,24,0.35)] md:block">
          <p className="text-[13px] text-ps-gray">December 05, 2025</p>
          <div className="mt-4 space-y-3">
            <div className="flex items-center gap-2 text-[14px]">
              <span className="size-2 rounded-full bg-ps-blue" />
              <span className="font-bold text-ps-ink">+₦525,250</span>
              <span className="ml-auto flex items-center gap-0.5 text-[12px] font-medium text-ps-green">
                <ArrowUpRight className="size-3" aria-hidden="true" />
                2.5%
              </span>
            </div>
            <div className="flex items-center gap-2 text-[14px]">
              <span className="size-2 rounded-full bg-ps-ink" />
              <span className="font-bold text-ps-ink">-₦135,000</span>
              <span className="ml-auto flex items-center gap-0.5 text-[12px] font-medium text-ps-red">
                <ArrowDownRight className="size-3" aria-hidden="true" />
                2.5%
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="ml-9 mt-3 grid grid-cols-9">
        {bars.map((bar) => (
          <span key={bar.month} className="text-center text-[12px] text-ps-gray sm:text-[13px]">
            {bar.month}
          </span>
        ))}
      </div>
    </div>
  )
}
