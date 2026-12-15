import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getMe, submitIdentity, type User } from '@/features/auth/api'
import { meQueryKey } from '@/features/auth/useSession'
import { IdentityPage } from './IdentityPage'

vi.mock('@/features/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/auth/api')>()
  return { ...actual, getMe: vi.fn(), submitIdentity: vi.fn() }
})

vi.mock('@/features/dashboard/TopNav', () => ({ TopNav: () => null }))

afterEach(() => {
  vi.clearAllMocks()
})

describe('IdentityPage', () => {
  it('lets users select an international ID and upload a document without sending it to the BVN/NIN API', async () => {
    const user = userEvent.setup()
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    const currentUser: User = {
      id: 'user-1',
      first_name: 'Ada',
      last_name: 'Lovelace',
      email: 'ada@example.com',
      phone: '+2348012345678',
      country: 'NG',
      kyc_status: 'in_progress',
      email_verified: true,
      created_at: '2026-01-01T00:00:00Z',
    }
    queryClient.setQueryData(meQueryKey, currentUser)
    vi.mocked(getMe).mockResolvedValue({ user: currentUser })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <IdentityPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    await user.click(screen.getByRole('radio', { name: /International ID/ }))
    expect(screen.getByRole('radio', { name: /Nigeria Identity/ })).not.toBeChecked()
    expect(screen.getByRole('radio', { name: /International ID/ })).toBeChecked()
    const driversLicenseOption = screen.getByRole('button', { name: "Driver's License" })
    await user.click(driversLicenseOption)
    expect(driversLicenseOption).toHaveAttribute('aria-pressed', 'true')

    const documentInput = screen.getByLabelText('Upload identity document')
    await user.upload(
      documentInput,
      new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'too-large.png', { type: 'image/png' }),
    )
    expect(screen.getByText('The document must be 2 MB or smaller.')).toBeInTheDocument()

    await user.upload(documentInput, new File(['document'], 'license.png', { type: 'image/png' }))

    expect(screen.getByText('license.png')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Submit for verification' }))

    expect(screen.getByText(/International ID verification is not available yet/)).toBeInTheDocument()
    expect(submitIdentity).not.toHaveBeenCalled()
    queryClient.clear()
  })
})