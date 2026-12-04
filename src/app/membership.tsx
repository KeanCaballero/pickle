/**
 * Reclub-style group membership (live mode). Anyone can have a profile;
 * the group's players, matches and rankings appear once they join with the
 * code. Members can see and share the code. Demo players are always in.
 */
import { Check, Copy, Share2, Users } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Sheet } from '../components/Sheet'
import { db } from '../db/schema'
import { isDemoMode } from '../lib/env'
import { auth } from './auth'
import { useSession } from './session'

const DISMISSED_KEY = 'pickle.join-prompt.dismissed'

/** true / false once the player is loaded; undefined while loading. */
export function useIsMember(): boolean | undefined {
  const { playerId } = useSession()
  const count = useLiveQuery(
    async () => (playerId ? db.group_members.where('player_id').equals(playerId).count() : undefined),
    [playerId],
  )
  if (isDemoMode) return true
  return count === undefined ? undefined : count > 0
}

function JoinGroupForm({ onJoined, autoFocus }: { onJoined?: () => void; autoFocus?: boolean }) {
  const { playerId } = useSession()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!playerId) return
    if (!code.trim()) return setError('Enter the group code.')
    setBusy(true)
    setError(null)
    const r = await auth.joinGroup(playerId, code)
    setBusy(false)
    if (!r.ok) return setError(r.error)
    onJoined?.()
  }

  return (
    <form noValidate onSubmit={submit}>
      <label htmlFor="join-code" className="sr-only">Group code</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="join-code"
          className="field min-w-0 flex-1 uppercase"
          placeholder="Group code"
          autoCapitalize="characters"
          autoComplete="off"
          autoFocus={autoFocus}
          value={code}
          onChange={(e) => {
            setError(null)
            setCode(e.target.value)
          }}
        />
        <button className="btn btn-primary w-full shrink-0 sm:w-auto" disabled={busy}>
          {busy ? 'Joining…' : 'Join group'}
        </button>
      </div>
      {error && <p className="mt-2 text-sm font-medium text-fault" role="alert">{error}</p>}
    </form>
  )
}

/** Shown on the dashboard (and anywhere group data is needed) until they join. */
export function JoinGroupCard({ reason }: { reason?: string }) {
  if (useIsMember() !== false) return null
  return (
    <section className="mt-6 rounded-[var(--radius-panel)] border border-ball/40 bg-surface p-5" aria-labelledby="join-card-title">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-full bg-ball text-court"><Users className="size-5" aria-hidden /></span>
        <h2 id="join-card-title" className="text-lg font-extrabold">Join your group</h2>
      </div>
      <p className="mt-2 text-sm text-muted">{reason ?? 'Enter the code from your group to see players, matches and rankings — and to start scoring.'}</p>
      <div className="mt-4"><JoinGroupForm /></div>
    </section>
  )
}

/** Pops up once per visit for players who haven't joined; ✕ to skip. */
export function JoinGroupPrompt() {
  const member = useIsMember()
  const [open, setOpen] = useState(() => sessionStorage.getItem(DISMISSED_KEY) !== '1')
  const close = () => {
    sessionStorage.setItem(DISMISSED_KEY, '1')
    setOpen(false)
  }
  if (member !== false) return null
  return (
    <Sheet open={open} onClose={close} title="Join your group">
      <p className="mb-4 text-muted">Got a code from your group? Enter it to see who's playing, your group's match history and rankings.</p>
      <JoinGroupForm onJoined={() => setOpen(false)} autoFocus />
      <button type="button" onClick={close} className="btn btn-ghost mt-3 w-full">I'll do it later</button>
    </Sheet>
  )
}

/** Members can reveal, copy and share the group code. */
export function InviteCard() {
  const member = useIsMember()
  const [code, setCode] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  if (isDemoMode || !member) return null

  async function reveal() {
    setError(null)
    const r = await auth.inviteCode()
    if (r.ok) setCode(r.value)
    else setError(r.error)
  }
  async function copy() {
    if (!code) return
    await navigator.clipboard?.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  async function share() {
    if (!code) return
    const text = `Join our PICKLE group with code ${code}: ${location.origin}/profiles`
    if (navigator.share) await navigator.share({ title: 'Join our PICKLE group', text }).catch(() => {})
    else await copy()
  }

  return (
    <section className="mt-5 rounded-2xl bg-surface p-4" aria-labelledby="invite-title">
      <h2 id="invite-title" className="font-extrabold">Invite players</h2>
      {!code ? (
        <>
          <p className="mt-1 text-sm text-muted">Share the group code so friends can join after making a profile.</p>
          <button type="button" onClick={reveal} className="btn btn-light mt-3">Show group code</button>
        </>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="numeric rounded-xl bg-raised px-4 py-2 text-xl font-black tracking-widest" aria-label={`Group code ${code}`}>{code}</span>
          <button type="button" onClick={copy} className="btn btn-ghost">
            {copied ? <Check className="size-5" aria-hidden /> : <Copy className="size-5" aria-hidden />} {copied ? 'Copied' : 'Copy'}
          </button>
          <button type="button" onClick={share} className="btn btn-ghost">
            <Share2 className="size-5" aria-hidden /> Share
          </button>
        </div>
      )}
      {error && <p className="mt-2 text-sm font-medium text-fault" role="alert">{error}</p>}
    </section>
  )
}
