import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { auth, type FoundPlayer } from '../app/auth'
import { Avatar } from '../components/Avatar'
import { Logo } from '../components/Logo'
import { db } from '../db/schema'
import { Button, Card, List, ListRow } from '../ui'

/**
 * Who's signing in? Players already on this device show as tiles; anyone
 * else finds themselves by name (their groups tell two Alexes apart), then
 * enters their PIN.
 */
export function ProfilesPage() {
  const local = useLiveQuery(() => db.players.orderBy('display_name').toArray(), [])
  const [q, setQ] = useState('')
  const [found, setFound] = useState<FoundPlayer[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const query = q.trim()
    if (query.length < 2) {
      setFound(null)
      setError(null)
      return
    }
    let cancelled = false
    const t = setTimeout(async () => {
      const r = await auth.findPlayers(query)
      if (cancelled) return
      if (r.ok) {
        setFound(r.value)
        setError(null)
      } else setError(r.error)
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [q])

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-10">
      <Link to="/" aria-label="PICKLE home">
        <Logo />
      </Link>
      <h1 className="display mt-10 text-[1.875rem]">Who's playing?</h1>
      <p className="mt-3 text-muted">Find your name, then enter your PIN.</p>

      <label htmlFor="who" className="sr-only">Your name</label>
      <div className="relative mt-8">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" aria-hidden />
        <input
          id="who"
          className="field pr-12 pl-12"
          placeholder="Your name"
          autoComplete="off"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button
          type="button"
          aria-label="Clear search"
          tabIndex={q.length > 0 ? 0 : -1}
          onClick={() => setQ('')}
          className={`pressable absolute top-1/2 right-1.5 grid size-10 -translate-y-1/2 place-items-center rounded-full text-muted transition-[opacity,transform,background-color] duration-150 ease-snap hover:bg-raised hover:text-text ${
            q.length > 0 ? 'scale-100 opacity-100' : 'pointer-events-none scale-90 opacity-0'
          }`}
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      {error && <p className="mt-2 text-sm font-medium text-fault" role="alert">{error}</p>}

      {found ? (
        found.length === 0 ? (
          <p className="mt-6 text-muted">No one called "{q.trim()}" yet. New here? Create a profile below.</p>
        ) : (
          <List label="Players found" className="mt-4">
            {found.map((p) => (
              <ListRow key={p.id} to={`/login/${p.id}`} leading={<Avatar avatar={p.avatar} size="md" />}
                title={p.display_name} subtitle={p.groups.length ? p.groups.join(' · ') : 'No group yet'} chevron />
            ))}
          </List>
        )
      ) : local?.length === 0 ? (
        <Card as="section" aria-label="New to PICKLE?" className="mt-6 p-5">
          <h2 className="text-lg font-bold">New to PICKLE?</h2>
          <p className="mt-2 text-muted">PICKLE keeps score and rankings for your pickleball group.</p>
          <p className="mt-1 text-muted">Your 6-digit PIN keeps others from playing as you.</p>
          <Button className="mt-4 w-full" icon={Plus} to="/create-profile">Create a profile</Button>
        </Card>
      ) : (
        !!local?.length && (
          <>
            <p className="label mt-8">On this device</p>
            <ul className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4">
              {local.map((p) => (
                <li key={p.id}>
                  <Link to={`/login/${p.id}`} className="flex flex-col items-center gap-2 rounded-2xl bg-surface px-2 py-4 transition-colors hover:bg-raised">
                    <Avatar avatar={p.avatar} size="lg" />
                    <span className="w-full truncate text-center text-sm font-bold">{p.display_name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )
      )}

      {!!local?.length && <Button variant="quiet" className="mt-8 w-full" icon={Plus} to="/create-profile">New player</Button>}
    </div>
  )
}
