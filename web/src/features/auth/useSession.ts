import { useQuery } from '@tanstack/react-query'
import { getMe, type User } from './api'

export const meQueryKey = ['me'] as const

export function useMe() {
  return useQuery({
    queryKey: meQueryKey,
    queryFn: async () => (await getMe()).user,
    retry: false,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  })
}

export function initials(user?: Pick<User, 'first_name' | 'last_name'>) {
  if (!user) return 'PS'
  return `${user.first_name[0] ?? ''}${user.last_name[0] ?? ''}`.toUpperCase()
}
