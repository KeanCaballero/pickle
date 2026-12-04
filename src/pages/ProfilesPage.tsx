import { useLiveQuery } from 'dexie-react-hooks'
import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { auth } from '../app/auth'
import { Avatar } from '../components/Avatar'
import { Logo } from '../components/Logo'
import { db } from '../db/schema'
import { isDemoMode } from '../lib/env'

export function ProfilesPage() {
  const players = useLiveQuery(() => db.players.orderBy('display_name').toArray(), [])

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-5 pt-5 pb-10">
      <Link to="/" aria-label="PICKLE home">
        <Logo />
      </Link>
      <h1 className="display mt-10 text-[clamp(3.5rem,17vw,6rem)]">Who's playing?</h1>
      <p className="mt-3 text-muted">Pick your profile to continue.</p>

      {players && players.length === 0 && (isDemoMode ? (
        <div className="mt-10 rounded-[var(--radius-panel)] border border-dashed border-line p-6">
          <p className="font-semibold">No players yet.</p>
          <p className="mt-1 text-sm text-muted">Create the first profile, then share the join code with your group.</p>
        </div>
      ) : (
        <JoinCodeForm />
      ))}

      <ul className="mt-8 grid grid-cols-3 gap-3 sm:grid-cols-4">
        {players?.map((p) => (
          <li key={p.id}>
            <Link
              to={`/login/${p.id}`}
              className="flex flex-col items-center gap-2 rounded-2xl bg-surface px-2 py-4 transition-colors hover:bg-raised"
            >
              <Avatar avatar={p.avatar} size="lg" />
              <span className="w-full truncate text-center text-sm font-bold uppercase">{p.display_name}</span>
            </Link>
          </li>
        ))}
      </ul>

      <Link
        to="/create-profile"
        className="btn mt-8 border-2 border-dashed border-line text-chalk hover:border-ball"
      >
        <Plus className="size-5" aria-hidden /> New player
      </Link>
    </div>
  )
}

/** Live mode, new device: show the group's profiles once the join code checks out. */
function JoinCodeForm() {
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [empty, setEmpty] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!code.trim()) return setError('Enter the group join code.')
    setBusy(true)
    setError(null)
    const r = await auth.loadProfiles(code)
    setBusy(false)
    if (!r.ok) return setError(r.error)
    setEmpty(r.value === 0)
  }

  return (
    <form noValidate onSubmit={submit} className="mt-10 rounded-[var(--radius-panel)] bg-surface p-6">
      <label htmlFor="group-code" className="block font-semibold">First time on this device?</label>
      <p className="mt-1 text-sm text-muted">Enter your group's join code to see who's playing.</p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input id="group-code" className="field min-w-0 flex-1 uppercase" autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="btn btn-light w-full shrink-0 sm:w-auto" disabled={busy}>{busy ? 'Checking…' : 'Show players'}</button>
      </div>
      {error && <p className="mt-2 text-sm font-medium text-fault" role="alert">{error}</p>}
      {empty && <p className="mt-2 text-sm text-muted">No one has joined yet. Create the first profile below.</p>}
    </form>
  )
}
