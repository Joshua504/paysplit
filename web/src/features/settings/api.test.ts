import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import { listAdminAudit, listAdminSalaries, listAdminUsers } from '@/features/admin/api'
import { exportDataUrl, updateNotificationPreferences } from './api'

describe('settings and admin api clients', () => {
  it('returns the expected export endpoint', () => {
    expect(exportDataUrl()).toBe('/api/v1/export')
  })

  it('passes query params cleanly for admin endpoints', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ users: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    await listAdminUsers({ q: 'ada', kyc_status: 'approved' })
    expect(fetchSpy).toHaveBeenLastCalledWith(
      '/api/v1/admin/users?q=ada&kyc_status=approved',
      expect.objectContaining({ credentials: 'include' }),
    )

    await listAdminSalaries({ status: 'successful' })
    expect(fetchSpy).toHaveBeenLastCalledWith(
      '/api/v1/admin/salaries?status=successful',
      expect.objectContaining({ credentials: 'include' }),
    )

    await listAdminAudit({ actor_type: 'admin', q: 'payin' })
    expect(fetchSpy).toHaveBeenLastCalledWith(
      '/api/v1/admin/audit?q=payin&actor_type=admin',
      expect.objectContaining({ credentials: 'include' }),
    )

    fetchSpy.mockRestore()
  })

  it('surfaces ApiError details when preference update fails', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({ code: 'unauthorized', message: 'Sign in to continue.', request_id: 'req-1' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      ),
    )

    await expect(updateNotificationPreferences({ in_app_enabled: false })).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      code: 'unauthorized',
      requestId: 'req-1',
    } satisfies Partial<ApiError>)

    fetchSpy.mockRestore()
  })
})
