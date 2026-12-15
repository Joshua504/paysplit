import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AdminProfilePage } from './AdminPages'
import { adminLogout, updateAdminProfile } from './api'

vi.mock('./api', () => ({
  adminLogout: vi.fn(),
  createAdminPayin: vi.fn(),
  getAdminPayin: vi.fn(),
  getAdminRun: vi.fn(),
  getAdminStats: vi.fn(),
  getAdminUser: vi.fn(),
  listAdminAudit: vi.fn(),
  listAdminPayins: vi.fn(),
  listAdminSalaries: vi.fn(),
  listAdminUsers: vi.fn(),
  updateAdminProfile: vi.fn(),
}))

vi.mock('./useAdminSession', () => ({
  useAdminMe: () => ({
    data: {
      id: 'admin-1',
      name: 'Marcus Vance',
      email: 'marcusvance@paysplit.com',
      created_at: '2025-01-15T12:00:00.000Z',
    },
  }),
}))

const admin = {
  id: 'admin-1',
  name: 'Marcus Vance',
  email: 'marcusvance@paysplit.com',
  created_at: '2025-01-15T12:00:00.000Z',
}

function renderSettings() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/admin/profile']}>
        <Routes>
          <Route path="/admin/profile" element={<AdminProfilePage />} />
          <Route path="/admin/login" element={<p>Admin login page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  vi.clearAllMocks()
})

describe('AdminProfilePage', () => {
  it('shows the signed-in admin details and read-only contact fields', () => {
    renderSettings()

    expect(screen.getByRole('heading', { name: 'Setting' })).toBeInTheDocument()
    expect(screen.getByText('Marcus Vance')).toBeInTheDocument()
    expect(screen.getByLabelText('First name')).toHaveValue('Marcus')
    expect(screen.getByLabelText('Last name')).toHaveValue('Vance')
    expect(screen.getByLabelText('Email address')).toHaveValue(admin.email)
    expect(screen.getByLabelText('Email address')).toHaveAttribute('readonly')
    expect(screen.getByLabelText('Phone number')).toHaveValue('Not available')
    expect(screen.getByText('2025-01-15')).toBeInTheDocument()
  })

  it('saves the admin name through the profile endpoint', async () => {
    const user = userEvent.setup()
    vi.mocked(updateAdminProfile).mockResolvedValue({ admin: { ...admin, name: 'Maya Vance' } })
    renderSettings()

    await user.clear(screen.getByLabelText('First name'))
    await user.type(screen.getByLabelText('First name'), 'Maya')
    await user.click(screen.getByRole('button', { name: 'Save personal details' }))

    await waitFor(() => expect(updateAdminProfile).toHaveBeenCalledWith({ name: 'Maya Vance' }, expect.anything()))
    expect(await screen.findByRole('status')).toHaveTextContent('Personal details saved.')
  })

  it('checks password confirmation before submitting a password change', async () => {
    const user = userEvent.setup()
    vi.mocked(updateAdminProfile).mockResolvedValue({ admin })
    renderSettings()

    await user.type(screen.getByLabelText('Current password'), 'current-password')
    await user.type(screen.getByLabelText('New password'), 'new-password-123')
    await user.type(screen.getByLabelText('Confirm new password'), 'different-password')
    await user.click(screen.getByRole('button', { name: 'Change password' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('New passwords do not match.')
    expect(updateAdminProfile).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText('Confirm new password'))
    await user.type(screen.getByLabelText('Confirm new password'), 'new-password-123')
    await user.click(screen.getByRole('button', { name: 'Change password' }))

    await waitFor(() => expect(updateAdminProfile).toHaveBeenCalledWith({
      current_password: 'current-password',
      new_password: 'new-password-123',
    }, expect.anything()))
    expect(await screen.findByRole('status')).toHaveTextContent('Password changed successfully.')
  })

  it('signs the admin out and returns to admin login', async () => {
    const user = userEvent.setup()
    vi.mocked(adminLogout).mockResolvedValue(undefined)
    renderSettings()

    await user.click(screen.getByRole('button', { name: 'Sign Out' }))

    expect(await screen.findByText('Admin login page')).toBeInTheDocument()
    expect(adminLogout).toHaveBeenCalledOnce()
  })
})