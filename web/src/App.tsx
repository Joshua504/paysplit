import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppShell } from '@/components/app/AppShell'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { DesignSystemPage } from '@/features/design/DesignSystemPage'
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
import { KYCCompletePage } from '@/features/onboarding/KYCCompletePage'
import { DestinationsPage } from '@/features/destinations/DestinationsPage'
import { WalletDetailPage } from '@/features/destinations/WalletDetailPage'
import { BeneficiaryDetailPage } from '@/features/destinations/BeneficiaryDetailPage'
import { RulesPage } from '@/features/rules/RulesPage'
import { SplitsPage } from '@/features/splits/SplitsPage'
import { TransactionsPage } from '@/features/transactions/TransactionsPage'
import { SetupChecklistPage } from '@/features/onboarding/SetupChecklistPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import {
  AdminForgotPasswordPage,
  AdminLoginPage,
  AdminResetPasswordPage,
  RequireAdminAuth,
  RequireAdminGuest,
} from '@/features/admin/AdminAuthPages'
import { AdminShell } from '@/features/admin/AdminShell'
import {
  AdminAuditPage,
  AdminDashboardPage,
  AdminPayinsPage,
  AdminProfilePage,
  AdminSalariesPage,
  AdminUserDetailPage,
  AdminUsersPage,
} from '@/features/admin/AdminPages'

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
              <Route path="/onboarding/setup" element={<SetupChecklistPage />} />
              <Route path="/wallets" element={<DestinationsPage tab="wallets" />} />
              <Route path="/wallets/:id" element={<WalletDetailPage />} />
              <Route path="/beneficiaries" element={<DestinationsPage tab="beneficiaries" />} />
              <Route path="/beneficiaries/:id" element={<BeneficiaryDetailPage />} />
              <Route path="/rules" element={<RulesPage />} />
              <Route path="/splits" element={<SplitsPage />} />
              <Route path="/transactions" element={<TransactionsPage />} />
              <Route path="/settings" element={<SettingsPage />} />

              <Route element={<AppShell />}>
                <Route path="/design" element={<DesignSystemPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>

            <Route element={<RequireAdminGuest />}>
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route path="/admin/forgot-password" element={<AdminForgotPasswordPage />} />
              <Route path="/admin/reset-password" element={<AdminResetPasswordPage />} />
            </Route>

            <Route element={<RequireAdminAuth />}>
              <Route element={<AdminShell />}>
                <Route path="/admin" element={<AdminDashboardPage />} />
                <Route path="/admin/users/:id" element={<AdminUserDetailPage />} />
                <Route path="/admin/users" element={<AdminUsersPage />} />
                <Route path="/admin/salaries" element={<AdminSalariesPage />} />
                <Route path="/admin/payins" element={<AdminPayinsPage />} />
                <Route path="/admin/audit" element={<AdminAuditPage />} />
                <Route path="/admin/profile" element={<AdminProfilePage />} />
              </Route>
            </Route>
          </Routes>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  )
}
