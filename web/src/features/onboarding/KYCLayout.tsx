import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/cn'
import { TopNav } from '@/features/dashboard/TopNav'

const steps = ['Profile Basics', 'Identity Verification', 'Biometrics Liveness']

export function KYCFrame({
  step,
  previous,
  skip,
  title,
  description,
  children,
}: {
  step: 0 | 1 | 2
  previous: string
  skip: string
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <div className="min-h-dvh bg-[#F7F8FA]">
      <TopNav mode="kyc" />

      <div className="mx-auto w-full max-w-[1440px] px-5 pt-0 lg:px-5">
        <h1 className="text-[27px] font-semibold tracking-[-0.02em] text-[#171918] sm:text-[30px]">
          Complete KYC
        </h1>
        <p className="mt-2 text-[13px]">
          <Link to="/dashboard" className="font-medium text-[#33A7F5] hover:underline">
            Dashboard
          </Link>
          <span className="mx-1.5 text-[#A0A5A3]">/</span>
          <span className="text-[#6F7472]">Onboarding</span>
        </p>
      </div>

      <div className="mx-auto mt-1 w-full max-w-[1440px] px-5 pb-10">
        <div className="rounded-[18px] border border-[#E4E4E4] bg-[#F9F9F9] p-4">
          <div className="grid gap-4 xl:grid-cols-[490px_minmax(0,1fr)]">
            <aside className="hidden min-h-[720px] flex-col items-center rounded-[10px] bg-gradient-to-b from-[#F7FBFF] to-[#F2F9FF] px-8 py-10 xl:flex">
              <div className="relative grid h-[116px] w-[130px] place-items-center">
                <span className="absolute h-[92px] w-[70px] -rotate-[9deg] rounded-[10px] border border-[#D7E8FF] bg-[#F4F9FF] shadow-[0_12px_28px_-14px_rgba(23,25,24,0.35)]" />
                <span className="absolute h-[94px] w-[72px] rotate-[5deg] rounded-[10px] border border-[#D7E8FF] bg-gradient-to-br from-white to-[#EAF4FF]" />
                <span className="relative flex h-[96px] w-[74px] flex-col items-center justify-between rounded-[9px] border border-[#BBD7FF] bg-gradient-to-br from-white to-[#EAF4FF] px-2.5 py-3 shadow-sm">
                  <span className="relative grid size-8 place-items-center rounded-full bg-gradient-to-br from-[#70B8FF] to-[#2878F4] shadow-sm">
                    <span className="absolute top-[5px] size-[7px] rounded-full bg-[#1769E8]" />
                    <span className="absolute bottom-[4px] h-[9px] w-[17px] rounded-t-full bg-[#1769E8]" />
                  </span>
                  <span className="w-full space-y-1">
                    <span className="block h-1.5 w-full rounded-full bg-gradient-to-r from-[#4F9CFF] to-[#2B78F1]" />
                    <span className="block h-1.5 w-4/5 rounded-full bg-gradient-to-r from-[#4F9CFF] to-[#2B78F1]" />
                    <span className="block h-1.5 w-3/5 rounded-full bg-gradient-to-r from-[#4F9CFF] to-[#2B78F1]" />
                  </span>
                </span>
              </div>

              <div className="mt-8 flex flex-col items-center gap-7">
                {steps.map((label, index) => {
                  const done = index < step
                  const active = index === step
                  return (
                    <div key={label} className="flex flex-col items-center gap-2.5">
                      <span
                        className={cn(
                          'grid size-6 place-items-center rounded-full',
                          done && 'bg-[#171918] text-white',
                          active && 'bg-[#33A7F5] text-white',
                          !done && !active && 'border border-[#C9C9C9] bg-white text-[#B5B5B5]',
                        )}
                      >
                        <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
                      </span>
                      <span
                        className={cn(
                          'text-[17px]',
                          active ? 'font-medium text-[#33A7F5]' : 'text-[#8A8F8C]',
                        )}
                      >
                        {label}
                      </span>
                    </div>
                  )
                })}
              </div>

              <p className="mt-12 max-w-[300px] text-center text-[13px] leading-relaxed text-[#6F7472]">
                We&apos;ll use this number for verification and messages about your account.
              </p>
            </aside>

            <div className="flex min-h-[720px] flex-col">
              <div className="flex h-[52px] items-center justify-between px-4 sm:px-5">
                <Link
                  to={previous}
                  className="flex items-center gap-1.5 text-[13px] text-[#171918] hover:text-[#33A7F5]"
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  Previous
                </Link>
                <Link
                  to={skip}
                  className="flex items-center gap-1.5 text-[13px] font-medium text-[#33A7F5] hover:underline"
                >
                  Skip step
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Link>
              </div>

              <div className="flex flex-1 flex-col rounded-[12px] border border-[#E4E4E4] bg-white px-6 py-8 sm:px-10 lg:px-[60px] lg:py-10">
                <div className="mb-5 flex items-center gap-2 xl:hidden">
                  {steps.map((label, index) => (
                    <span
                      key={label}
                      className={cn(
                        'h-1.5 flex-1 rounded-full',
                        index < step && 'bg-[#171918]',
                        index === step && 'bg-[#33A7F5]',
                        index > step && 'bg-[#E4E4E4]',
                      )}
                    />
                  ))}
                </div>

                <h2 className="text-[24px] font-semibold tracking-[-0.02em] text-[#171918] sm:text-[30px]">
                  {title}
                </h2>
                <p className="mt-1.5 text-[14px] leading-relaxed text-[#6F7472] sm:text-[15px]">
                  {description}
                </p>

                <div className="mt-3 flex flex-1 flex-col">{children}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
