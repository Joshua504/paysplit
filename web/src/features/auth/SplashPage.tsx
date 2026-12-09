import { Navigate } from 'react-router-dom'
import { useMe } from './useSession'
import { SplashScreen } from './ui'

export function SplashPage() {
  const { data, isLoading, isError } = useMe()
  if (isLoading) return <SplashScreen />
  if (isError || !data) return <Navigate to="/login" replace />
  return <Navigate to="/dashboard" replace />
}
