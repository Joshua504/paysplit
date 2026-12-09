import { Link, Navigate } from 'react-router-dom'
import { useMe } from '@/features/auth/useSession'
import { BackLink } from '@/features/auth/ui'
import { CheckBadge, FlowSteps, SuccessBurst } from './pieces'

export function KYCCompletePage() {
  const { data: user } = useMe()

  if (user && user.kyc_status !== 'approved') {
    return <Navigate to="/onboarding/liveness" replace />
  }

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden">
      <SuccessBurst />
      <div className="relative flex justify-end">
        <Link to="/dashboard" className="text-[11px] font-medium text-[#7C7C7C] hover:text-[#171918]">
          Skip
        </Link>
      </div>

      <div className="relative flex flex-col items-center pt-4 text-center">
        <CheckBadge />
        <h1 className="mt-5 text-[20px] font-bold tracking-[-0.02em] text-[#171918]">Identity Approved</h1>
        <p className="mt-2 max-w-[290px] text-[12px] leading-relaxed text-[#7C7C7C]">
          Your BVN and liveness check have been authenticated by the provider.
        </p>
      </div>

      <div className="relative mt-8">
        <FlowSteps firstComplete secondActive />
      </div>

      <div className="relative mt-auto pt-8">
        <Link
          to="/onboarding/setup"
          className="flex h-11 w-full items-center justify-center rounded-lg bg-[#33A7F5] text-[13px] font-semibold text-white transition-colors hover:bg-[#1E9AE8]"
        >
          Continue to Setup Checklist
        </Link>
      </div>
    </div>
  )
}

export function SetupPlaceholderPage() {
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex items-center gap-3">
        <BackLink to="/onboarding/complete" />
        <h1 className="text-[17px] font-semibold text-[#171918]">Setup Checklist</h1>
      </div>

      <div className="mt-8 rounded-xl border border-[#E4E4E4] bg-white p-5">
        <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[#33A7F5]">Step 2</p>
        <h2 className="mt-2 text-[18px] font-semibold text-[#171918]">Income, wallets &amp; rules</h2>
        <p className="mt-2 text-[12px] leading-relaxed text-[#7C7C7C]">
          Your identity is approved. Employer details, salary day, wallets and split rules are built in
          the next phase.
        </p>
      </div>

      <Link
        to="/dashboard"
        className="mt-auto flex h-11 items-center justify-center rounded-lg bg-[#33A7F5] text-[13px] font-semibold text-white hover:bg-[#1E9AE8]"
      >
        Go to Dashboard
      </Link>
    </div>
  )
}
