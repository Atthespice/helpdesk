import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { Button } from './Button'

const NAV_LINK_CLASS = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors ${
    isActive ? 'bg-brand-500 text-white' : 'text-gray-700 hover:bg-gray-100'
  }`

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth()
  return (
    <>
      <NavLink to="/" end className={NAV_LINK_CLASS} onClick={onNavigate}>
        Tickets
      </NavLink>
      {(user?.role === 'admin' || user?.role === 'super_admin') && (
        <>
          <NavLink to="/admin/dashboard" className={NAV_LINK_CLASS} onClick={onNavigate}>
            Dashboard
          </NavLink>
          <NavLink to="/admin/users" className={NAV_LINK_CLASS} onClick={onNavigate}>
            Users
          </NavLink>
          <NavLink to="/admin/kb" className={NAV_LINK_CLASS} onClick={onNavigate}>
            KB Audit
          </NavLink>
          <NavLink to="/admin/sla" className={NAV_LINK_CLASS} onClick={onNavigate}>
            SLA Config
          </NavLink>
        </>
      )}
    </>
  )
}

function Nav() {
  const { user, logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)

  if (!user) return null

  return (
    <header className="border-b border-gray-200 bg-white shadow-sm">
      <div className="flex items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-4">
          <Link to="/" className="text-lg font-semibold whitespace-nowrap">
            Helpdesk
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            <NavLinks />
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-3 text-sm text-gray-600 sm:flex">
            <span>
              {user.name} ({user.role})
            </span>
            <Button variant="ghost" size="sm" onClick={() => logout()}>
              Sign out
            </Button>
          </div>

          <button
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="Toggle menu"
            aria-expanded={menuOpen}
            className="rounded-lg p-1.5 hover:bg-gray-100 md:hidden"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-6 w-6"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              {menuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="flex flex-col gap-1 border-t border-gray-200 px-4 py-3 md:hidden">
          <NavLinks onNavigate={() => setMenuOpen(false)} />
          <div className="mt-2 flex items-center justify-between border-t border-gray-100 pt-2 text-sm text-gray-600">
            <span>
              {user.name} ({user.role})
            </span>
            <Button variant="ghost" size="sm" onClick={() => logout()}>
              Sign out
            </Button>
          </div>
        </div>
      )}
    </header>
  )
}

export default Nav
