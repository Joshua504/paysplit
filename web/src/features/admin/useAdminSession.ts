import { useQuery } from '@tanstack/react-query'
import { getAdminMe } from './api'

export function useAdminMe() {
  return useQuery({
    queryKey: ['admin-me'],
    queryFn: async () => (await getAdminMe()).admin,
    retry: false,
    staleTime: 60_000,
  })
}
