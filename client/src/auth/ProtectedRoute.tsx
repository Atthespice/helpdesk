import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'

// super_admin is a superset of admin, not a separate track — an "admin" route requirement
// is satisfied by either. See server/src/auth/middleware.ts's ADMIN_ROLES for the server-side
// equivalent.
function ProtectedRoute({ children, role }: { children: ReactNode; role?: 'admin' }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return null
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (role === 'admin' && user.role !== 'admin' && user.role !== 'super_admin') {
    return <Navigate to="/" replace />
  }

  return <>{children}</>
}

export default ProtectedRoute
