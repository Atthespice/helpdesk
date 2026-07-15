const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001'

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })

  if (!res.ok) {
    // Session expired mid-use (e.g. cookie expired) on a route other than the auth ones
    // themselves, where a 401 is either expected (initial /auth/me check) or means "wrong
    // credentials" (/auth/login) rather than "you got logged out" — AuthContext listens for
    // this to clear its state so ProtectedRoute redirects, instead of callers each showing a
    // generic "failed to load" error.
    if (res.status === 401 && path !== '/auth/me' && path !== '/auth/login') {
      window.dispatchEvent(new Event('auth:unauthorized'))
    }
    const body = await res.json().catch(() => ({}))
    throw new ApiError(res.status, body.error ?? res.statusText)
  }

  if (res.status === 204) return undefined as T
  return res.json()
}
