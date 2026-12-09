import { Link } from 'react-router-dom'
import { useMe } from '@/features/auth/useSession'
import { CheckBadge, FlowSteps, SuccessBurst } from './pieces'

export function OnboardingSuccessPage() {
  const { data: user } = useMe()

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden">
      <SuccessBurst />

      <div className="relative flex flex-col items-center pt-8 text-center">
        <CheckBadge />
        <h1 className="mt-5 text-[20px] font-bold tracking-[-0.02em] text-[#171918]">
          Welcome to PaySplit, {user?.first_name ?? 'there'}!
        </h1>
        <p className="mt-2 max-w-[300px] text-[12px] leading-relaxed text-[#7C7C7C]">
          Your account has been created successfully. Let&apos;s personalise your profile and set up
          your salary partitions in under 3 minutes.
        </p>
      </div>

      <div className="relative mt-8">
        <FlowSteps firstComplete={false} secondActive={false} />
      </div>

      <div className="relative mt-auto flex gap-2.5 pt-8">
        <Link
          to="/dashboard"
          className="flex h-11 flex-1 items-center justify-center rounded-lg border border-[#33A7F5] bg-white text-[13px] font-semibold text-[#33A7F5] transition-colors hover:bg-[#EAF6FF]"
        >
          Go to Dashboard
        </Link>
        <Link
          to="/onboarding/profile"
          className="flex h-11 flex-1 items-center justify-center rounded-lg bg-[#33A7F5] text-[13px] font-semibold text-white transition-colors hover:bg-[#1E9AE8]"
        >
          Continue to KYC
        </Link>
      </div>
    </div>
  )
}
