import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import {
  ArrowLeftRight,
  Layers,
  Settings,
  SlidersHorizontal,
  Users,
  Wallet,
} from 'lucide-react'
import { AppShell } from '@/components/app/AppShell'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { DesignSystemPage } from '@/features/design/DesignSystemPage'
import { ComingSoonPage } from '@/features/placeholder/ComingSoonPage'
import { NotFoundPage } from '@/features/placeholder/NotFoundPage'
import { AuthBackdrop } from '@/features/auth/ui'
import { RequireAuth, RequireGuest } from '@/features/auth/guards'
import { LandingPage } from '@/features/landing/LandingPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { RegisterPage } from '@/features/auth/RegisterPage'
import { VerifyEmailPage } from '@/features/auth/VerifyEmailPage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { OnboardingSuccessPage } from '@/features/onboarding/OnboardingSuccessPage'
import { ProfileBasicsPage } from '@/features/onboarding/ProfileBasicsPage'
import { IdentityPage } from '@/features/onboarding/IdentityPage'
import { LivenessPage } from '@/features/onboarding/LivenessPage'
import { KYCCompletePage, SetupPlaceholderPage } from '@/features/onboarding/KYCCompletePage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />

            <Route element={<AuthBackdrop />}>
              <Route element={<RequireGuest />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/verify-email" element={<VerifyEmailPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
              </Route>
            </Route>

            <Route element={<RequireAuth />}>
              <Route path="/dashboard" element={<DashboardPage />} />

              <Route element={<AuthBackdrop />}>
                <Route path="/onboarding" element={<OnboardingSuccessPage />} />
              </Route>

              <Route path="/onboarding/profile" element={<ProfileBasicsPage />} />
              <Route path="/onboarding/identity" element={<IdentityPage />} />
              <Route path="/onboarding/liveness" element={<LivenessPage />} />
              <Route path="/onboarding/complete" element={<KYCCompletePage />} />
              <Route path="/onboarding/setup" element={<SetupPlaceholderPage />} />

              <Route element={<AppShell />}>
              <Route
                path="/wallets"
                element={
                  <ComingSoonPage
                    title="Wallets"
                    description="Name each goal, set a target and watch the balance move as every salary lands."
                    phase="Phase 3"
                    icon={<Wallet />}
                    bullets={[
                      'Create wallets with a category, target and description',
                      'Balances, target progress and linked rule',
                      'Block deletion while money or a pending transfer remains',
                      'Move money back to the salary account where supported',
                    ]}
                  />
                }
              />
              <Route
                path="/beneficiaries"
                element={
                  <ComingSoonPage
                    title="Beneficiaries"
                    description="The people and bills you pay every month, verified once and paid automatically."
                    phase="Phase 3"
                    icon={<Users />}
                    bullets={[
                      'Account-name lookup before anything is saved',
                      'Masked account details and categories',
                      'Linked rule and full transfer history',
                      'Edit or remove without losing history',
                    ]}
                  />
                }
              />
              <Route
                path="/rules"
                element={
                  <ComingSoonPage
                    title="Rules"
                    description="One destination, one amount, one priority. Rules decide where each salary goes."
                    phase="Phase 4"
                    icon={<SlidersHorizontal />}
                    bullets={[
                      'Fixed amounts or percentages of the original salary',
                      'Priority 1 to 10 with older rules first on ties',
                      'Review before activation, then pause or resume',
                      'A preview of the exact split before it runs',
                    ]}
                  />
                }
              />
              <Route
                path="/splits"
                element={
                  <ComingSoonPage
                    title="Splits"
                    description="Every salary run, with the requested and actual amount for each rule."
                    phase="Phase 4"
                    icon={<Layers />}
                    bullets={[
                      'Automatic split when a salary is confirmed',
                      'Run Now with a fresh preview and confirmation',
                      'Skip reasons when funds are short',
                      'Status: successful, partially completed or failed',
                    ]}
                  />
                }
              />
              <Route
                path="/transactions"
                element={
                  <ComingSoonPage
                    title="Transactions"
                    description="Search every movement, open the detail and download a receipt."
                    phase="Phase 5"
                    icon={<ArrowLeftRight />}
                    bullets={[
                      'Filters by type, status, destination and date',
                      'Receipts for salary and transfer records',
                      'CSV and PDF statements',
                      'Loading, empty and error states on every list',
                    ]}
                  />
                }
              />
              <Route
                path="/settings"
                element={
                  <ComingSoonPage
                    title="Settings"
                    description="Profile, security, salary day, notifications, export and account closure."
                    phase="Phase 6"
                    icon={<Settings />}
                    bullets={[
                      'KYC status and re-verification',
                      'Salary account and salary day',
                      'Notification preferences',
                      'Data export and closure that keeps required records',
                    ]}
                  />
                }
              />
                <Route path="/design" element={<DesignSystemPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Routes>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  )
}
