import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useMe } from './useSession'
import { SplashScreen } from './ui'

export function RequireAuth() {
  const { data, isLoading, isError } = useMe()
  const location = useLocation()

  if (isLoading) return <SplashScreen />
  if (isError || !data) {
    const from = `${location.pathname}${location.search}`
    return <Navigate to="/login" replace state={{ from }} />
  }
  return <Outlet />
}

export function RequireGuest() {
  const { data, isLoading } = useMe()
  if (isLoading) return <SplashScreen />
  if (data) return <Navigate to="/dashboard" replace />
  return <Outlet />
}
