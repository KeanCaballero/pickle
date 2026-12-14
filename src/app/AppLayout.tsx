import { House, ListOrdered, Swords, User, Users } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { Logo } from '../components/Logo'
import { StatusPill } from '../components/StatusPill'

const NAV = [
  { to: '/home', label: 'Home', icon: House },
  { to: '/matches', label: 'Matches', icon: Swords },
  { to: '/players', label: 'Groups', icon: Users },
  { to: '/rankings', label: 'Rankings', icon: ListOrdered },
  { to: '/profile', label: 'Profile', icon: User },
]

export function AppLayout() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col">
      <header className="flex items-center justify-between px-5 pt-4 pb-2">
        <Logo />
        <StatusPill />
      </header>
      <main className="flex-1 px-5 pt-2 pb-32">
        <Outlet />
      </main>
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-court/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      >
        <ul className="mx-auto grid max-w-2xl grid-cols-5">
          {NAV.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={to !== '/matches'}
                className={({ isActive }) =>
                  `flex min-h-16 flex-col items-center justify-center gap-1 text-[0.6875rem] font-semibold ${
                    isActive ? 'text-accent' : 'text-muted hover:text-chalk'
                  }`
                }
              >
                <Icon className="size-5" aria-hidden />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
