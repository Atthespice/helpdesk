export interface AuthUser {
  id: string
  name: string
  email: string
  role: 'super_admin' | 'admin' | 'agent'
  team: string | null
  active: boolean
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser
    }
  }
}
