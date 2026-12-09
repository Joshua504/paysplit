import { Link, Navigate } from 'react-router-dom'
import { useMe } from '@/features/auth/useSession'
import { TopNav } from '@/features/dashboard/TopNav'
import { CheckBadge, FlowSteps, SuccessBurst } from './pieces'
import { KYCFrame } from './KYCLayout'

export function KYCCompletePage() {
  const { data: user } = useMe()

  if (user && user.kyc_status !== 'approved') {
    return <Navigate to="/onboarding/liveness" replace />
  }

  return (
    <div className="relative min-h-dvh">
      <div className="pointer-events-none select-none" aria-hidden="true">
        <KYCFrame
          step={2}
          previous="/onboarding/identity"
          skip="/dashboard"
          title="Biometric Liveness Verification"
          description="Ensure you are in good lighting. Look directly into the camera frame."
        >
          <div className="flex flex-1 flex-col">
            <div className="h-[300px] w-full rounded-[12px] bg-[#EAF6FF] sm:h-[310px]" />
            <p className="mt-4 text-center text-[13px] text-[#171918]">Position your face inside the oval</p>
            <div className="mt-5 flex h-[54px] items-center justify-center rounded-xl bg-[#33A7F5] text-[15px] font-semibold text-white">
              Take shot
            </div>
          </div>
        </KYCFrame>
      </div>

      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101614]/40 px-4">
        <div className="relative w-full max-w-[415px] overflow-hidden rounded-[20px] bg-white px-6 py-7 shadow-[0_32px_80px_-24px_rgba(0,0,0,0.5)]">
          <SuccessBurst />
          <div className="relative flex flex-col items-center text-center">
            <CheckBadge className="size-16" />
            <h1 className="mt-4 text-[20px] font-bold tracking-[-0.02em] text-[#171918]">
              Identity Approved
            </h1>
            <p className="mt-2 text-[12px] leading-relaxed text-[#6F7472]">
              Your BVN and liveness check have been authenticated by the provider.
            </p>
          </div>

          <div className="relative mt-6">
            <FlowSteps firstComplete secondActive />
          </div>

          <Link
            to="/onboarding/setup"
            className="relative mt-6 flex h-[50px] items-center justify-center rounded-xl bg-[#33A7F5] text-[14px] font-semibold text-white transition-colors hover:bg-[#1E9AE8]"
          >
            Continue to Setup Checklist
          </Link>
        </div>
      </div>
    </div>
  )
}

export function SetupPlaceholderPage() {
  return (
    <div className="min-h-dvh bg-[#F7F8FA]">
      <TopNav mode="kyc" />
      <div className="mx-auto max-w-[720px] px-5 py-12">
        <div className="rounded-[18px] border border-[#E4E4E4] bg-white p-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#33A7F5]">Step 2</p>
          <h1 className="mt-2 text-[28px] font-semibold tracking-[-0.02em] text-[#171918]">
            Setup Checklist
          </h1>
          <p className="mt-3 text-[14px] leading-relaxed text-[#6F7472]">
            Your identity is approved. Employer details, salary day, wallets and split rules are built
            in Phase 3.
          </p>
          <Link
            to="/dashboard"
            className="mt-8 flex h-[50px] items-center justify-center rounded-xl bg-[#33A7F5] text-[14px] font-semibold text-white hover:bg-[#1E9AE8]"
          >
            Go to Dashboard
          </Link>
        </div>
      </div>
    </div>
  )
}
