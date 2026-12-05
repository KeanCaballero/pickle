import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useIsAdmin } from '../app/admin'
import { auth, type FoundPlayer } from '../app/auth'
import { Avatar, AVATARS } from '../components/Avatar'
import { Sheet } from '../components/Sheet'
import { isDemoMode } from '../lib/env'

type Action = { kind: 'edit' | 'pin'; player: FoundPlayer }

/** Admins only: find a player, open their profile, reset a PIN, fix a name or avatar. */
export function AdminPage() {
  const admin = useIsAdmin()
  const [q, setQ] = useState('')
  const [results, setResults] = useState<FoundPlayer[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [action, setAction] = useState<Action | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    const needle = q.trim()
    if (needle.length < 2) return setResults(null)
    let live = true
    const t = setTimeout(async () => {
      const r = await auth.findPlayers(needle)
      if (!live) return
      if (r.ok) {
        setResults(r.value)
        setError(null)
      } else setError(r.error)
    }, 250)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [q, notice])

  if (admin === undefined) return null
  if (!admin) return <Navigate to="/home" replace />

  return (
    <div>
      <h1 className="display text-6xl">Admin</h1>
      {isDemoMode && <p className="mt-1 text-sm text-muted">Demo: the first profile on this phone is the admin.</p>}

      <label className="mt-6 flex items-center gap-3 rounded-2xl bg-surface px-4">
        <Search className="size-5 text-muted" aria-hidden />
        <input className="min-h-14 flex-1 bg-transparent outline-none" placeholder="Search players" aria-label="Search players"
          value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {notice && <p role="status" className="mt-4 rounded-xl bg-ball/20 px-4 py-3 text-sm font-semibold">{notice}</p>}
      {error && <p role="alert" className="mt-4 text-sm font-semibold text-paddle">{error}</p>}
      {results && results.length === 0 && <p className="mt-4 text-sm text-muted">No players match “{q.trim()}”.</p>}

      <ul className="mt-4 flex flex-col gap-2">
        {results?.map((p) => (
          <li key={p.id} className="rounded-2xl bg-surface p-3">
            <div className="flex items-center gap-3">
              <Avatar avatar={p.avatar} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold uppercase">{p.display_name}</p>
                <p className="truncate text-xs text-muted">{p.groups.length ? p.groups.join(', ') : 'No group yet'}</p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <Link to={`/players/${p.id}`} className="btn btn-ghost min-h-11 px-2 text-xs">Profile</Link>
              <button className="btn btn-ghost min-h-11 px-2 text-xs" onClick={() => setAction({ kind: 'edit', player: p })}>Edit {p.display_name}</button>
              <button className="btn btn-ghost min-h-11 px-2 text-xs" onClick={() => setAction({ kind: 'pin', player: p })}>Reset PIN</button>
            </div>
          </li>
        ))}
      </ul>

      {action?.kind === 'edit' && (
        <EditSheet player={action.player} onClose={() => setAction(null)} onDone={(name) => { setAction(null); setNotice(`Saved ${name}.`) }} />
      )}
      {action?.kind === 'pin' && (
        <PinSheet player={action.player} onClose={() => setAction(null)} onDone={() => { setAction(null); setNotice(`New PIN set for ${action.player.display_name}. Tell them in person.`) }} />
      )}
    </div>
  )
}

function EditSheet({ player, onClose, onDone }: { player: FoundPlayer; onClose: () => void; onDone: (name: string) => void }) {
  const [name, setName] = useState(player.display_name)
  const [avatar, setAvatar] = useState(player.avatar)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function save() {
    const trimmed = name.trim()
    if (!trimmed || trimmed.length > 20) return setError('Names are 1 to 20 characters.')
    setBusy(true)
    const r = await auth.editPlayer(player.id, { display_name: trimmed, avatar })
    setBusy(false)
    if (r.ok) onDone(trimmed)
    else setError(r.error)
  }
  return (
    <Sheet open onClose={onClose} title={`Edit ${player.display_name}`}>
      <label className="label" htmlFor="admin-name">Display name</label>
      <input id="admin-name" className="field mt-2 w-full" maxLength={20} value={name} onChange={(e) => setName(e.target.value)} />
      <fieldset className="mt-4">
        <legend className="label">Avatar</legend>
        <div className="mt-2 grid grid-cols-8 gap-1">
          {AVATARS.map((a) => (
            <button key={a} type="button" aria-label={a} aria-pressed={avatar === a} onClick={() => setAvatar(a)}
              className={`grid aspect-square place-items-center rounded-xl text-2xl ${avatar === a ? 'bg-ball' : 'bg-surface'}`}>{a}</button>
          ))}
        </div>
      </fieldset>
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-paddle">{error}</p>}
      <button className="btn btn-primary mt-5 w-full" disabled={busy} onClick={save}>Save</button>
    </Sheet>
  )
}

function PinSheet({ player, onClose, onDone }: { player: FoundPlayer; onClose: () => void; onDone: () => void }) {
  const [pin, setPin] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function save() {
    if (!/^\d{6}$/.test(pin)) return setError('A PIN is 6 digits.')
    if (pin !== confirm) return setError("The PINs don't match.")
    setBusy(true)
    const r = await auth.resetPin(player.id, pin)
    setBusy(false)
    if (r.ok) onDone()
    else setError(r.error)
  }
  const digits = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => set(e.target.value.replace(/\D/g, '').slice(0, 6))
  return (
    <Sheet open onClose={onClose} title={`Reset ${player.display_name}'s PIN`}>
      <p className="text-sm text-muted">Only the PIN changes. Their matches and PickleRank stay.</p>
      <label className="label mt-4 block" htmlFor="admin-pin">New PIN</label>
      <input id="admin-pin" className="field mt-2 w-full" type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={digits(setPin)} />
      <label className="label mt-4 block" htmlFor="admin-pin2">Confirm new PIN</label>
      <input id="admin-pin2" className="field mt-2 w-full" type="password" inputMode="numeric" autoComplete="new-password" value={confirm} onChange={digits(setConfirm)} />
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-paddle">{error}</p>}
      <button className="btn btn-primary mt-5 w-full" disabled={busy} onClick={save}>Set new PIN</button>
    </Sheet>
  )
}
