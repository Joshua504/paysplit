import { Link } from 'react-router-dom'
import { Check, Star } from 'lucide-react'
import { useMe } from '@/features/auth/useSession'
import { AuthModal } from '@/features/auth/ui'
import { SuccessBurst } from './pieces'

export function OnboardingSuccessPage() {
  const { data: user } = useMe()

  const steps = [
    { label: 'Step 1', title: 'Profile & Identity Verification', subtitle: 'Biometric liveness' },
    { label: 'Step 2', title: 'Setup Checklist', subtitle: 'Income, vaults & rules' },
  ]

  return (
    <AuthModal size="success" className="flex flex-col overflow-hidden sm:min-h-[638px]">
      <SuccessBurst />

      <div className="relative flex flex-col items-center pt-4 text-center">
        <span className="grid size-[112px] place-items-center rounded-full bg-gradient-to-br from-[#17415D] to-[#0F2A3D] shadow-[0_22px_44px_-20px_rgba(23,65,93,0.6)]">
          <Check className="size-14 text-white" strokeWidth={3} aria-hidden="true" />
        </span>
        <h1 className="mt-8 text-[27px] font-bold tracking-[-0.02em] text-[#171918] sm:text-[30px]">
          Welcome to PaySplit, {user?.first_name ?? 'there'}
        </h1>
        <p className="mt-2 max-w-[600px] text-[14px] leading-relaxed text-[#6F7472] sm:text-[15px]">
          Your account and security credentials are confirmed. Let&apos;s personalise your profile and
          set up your salary partitions in under 3 minutes.
        </p>
      </div>

      <div className="relative mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {steps.map((step) => (
          <div key={step.label} className="rounded-[12px] border border-[#E4E4E4] bg-white p-5 text-left">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F1F1] px-3 py-1 text-[11px] font-medium text-[#8A8F8C]">
              <Star className="size-3" aria-hidden="true" />
              {step.label}
            </span>
            <p className="mt-4 text-[18px] font-semibold text-[#171918]">{step.title}</p>
            <p className="mt-1 text-[14px] text-[#6F7472]">{step.subtitle}</p>
          </div>
        ))}
      </div>

      <div className="relative mt-auto border-t border-[#E4E4E4] pt-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Link
            to="/dashboard"
            className="flex h-[60px] items-center justify-center rounded-[10px] border border-[#D9D9D9] bg-white text-[16px] font-medium text-[#171918] transition-colors hover:bg-[#F7F8FA]"
          >
            Go to Dashboard
          </Link>
          <Link
            to="/onboarding/profile"
            className="flex h-[60px] items-center justify-center rounded-[10px] bg-[#33A7F5] text-[16px] font-medium text-white transition-colors hover:bg-[#1E9AE8]"
          >
            Continue to KYC
          </Link>
        </div>
      </div>
    </AuthModal>
  )
}
