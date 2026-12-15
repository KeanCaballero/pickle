/**
 * Groups, Reclub-style: start a group (you host it and share its code) or
 * join one with a code. A player can be in many. Without a group you can
 * still look around; scoring needs one.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Copy, Plus, Share2, Users } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { InviteQr } from '../components/InviteQr'
import { Sheet } from '../components/Sheet'
import { Button, useToast } from '../ui'
import { db, type GroupRow } from '../db/schema'
import { auth } from './auth'
import { useSession } from './session'

const DISMISSED_KEY = 'pickle.group-choice.dismissed'

/** My groups, by name; undefined while loading. */
export function useMyGroups(): GroupRow[] | undefined {
  const { playerId } = useSession()
  return useLiveQuery(async () => {
    if (!playerId) return []
    const ids = (await db.group_members.where('player_id').equals(playerId).toArray()).map((m) => m.group_id)
    const groups = (await db.groups.bulkGet(ids)).filter((g): g is GroupRow => !!g)
    return groups.sort((a, b) => a.name.localeCompare(b.name))
  }, [playerId])
}

function InlineForm({
  id,
  label,
  placeholder,
  button,
  busyLabel,
  upper,
  onSubmit,
}: {
  id: string
  label: string
  placeholder: string
  button: string
  busyLabel: string
  upper?: boolean
  onSubmit: (value: string) => Promise<string | null>
}) {
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!value.trim()) return setError(`Enter the ${label.toLowerCase()}.`)
    setBusy(true)
    setError(null)
    const err = await onSubmit(value)
    setBusy(false)
    if (err) setError(err)
  }

  return (
    <form noValidate onSubmit={submit}>
      <label htmlFor={id} className="label mb-2 block">{label}</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={id}
          className={`field min-w-0 flex-1 ${upper ? 'code-field' : ''}`}
          placeholder={placeholder}
          autoCapitalize={upper ? 'characters' : 'words'}
          autoComplete="off"
          maxLength={upper ? 12 : 30}
          autoFocus
          value={value}
          onChange={(e) => {
            setError(null)
            setValue(e.target.value)
          }}
        />
        <button className="btn btn-primary w-full shrink-0 sm:w-auto" disabled={busy}>
          {busy ? busyLabel : button}
        </button>
      </div>
      {error && <p className="mt-2 text-sm font-medium text-fault" role="alert">{error}</p>}
    </form>
  )
}

/** Big code with Copy and Share. */
export function CodeDisplay({ code, groupName }: { code: string; groupName: string }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    await navigator.clipboard?.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  async function share() {
    const text = `Join ${groupName} on PICKLE with code ${code}: ${location.origin}/profiles`
    if (navigator.share) await navigator.share({ title: `Join ${groupName} on PICKLE`, text }).catch(() => {})
    else await copy()
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="numeric rounded-xl bg-raised px-4 py-2 text-2xl font-black tracking-widest" aria-label={`Group code ${code}`}>
        {code}
      </span>
      <button type="button" onClick={copy} className="btn btn-ghost">
        {copied ? <Check className="size-5" aria-hidden /> : <Copy className="size-5" aria-hidden />} {copied ? 'Copied' : 'Copy'}
      </button>
      <button type="button" onClick={share} className="btn btn-ghost">
        <Share2 className="size-5" aria-hidden /> Share
      </button>
    </div>
  )
}

type Mode = { kind: 'choose' } | { kind: 'join' } | { kind: 'start' } | { kind: 'started'; code: string; name: string }

/** The two ways in: join with a code, or start (and host) a group. */
export function GroupChoice({ onDone }: { onDone?: () => void }) {
  const [mode, setMode] = useState<Mode>({ kind: 'choose' })

  if (mode.kind === 'join') {
    return (
      <div>
        <InlineForm
          id="join-code"
          label="Group code"
          placeholder="e.g. K7M2QP"
          button="Join group"
          busyLabel="Joining…"
          upper
          onSubmit={async (code) => {
            const r = await auth.joinGroup(code)
            if (!r.ok) return r.error
            onDone?.()
            return null
          }}
        />
        <button type="button" className="btn btn-ghost mt-2 w-full" onClick={() => setMode({ kind: 'choose' })}>Back</button>
      </div>
    )
  }
  if (mode.kind === 'start') {
    return (
      <div>
        <InlineForm
          id="group-name"
          label="Group name"
          placeholder="e.g. Tuesday Crew"
          button="Start group"
          busyLabel="Starting…"
          onSubmit={async (name) => {
            const r = await auth.createGroup(name)
            if (!r.ok) return r.error
            setMode({ kind: 'started', code: r.value.code, name: name.trim() })
            return null
          }}
        />
        <button type="button" className="btn btn-ghost mt-2 w-full" onClick={() => setMode({ kind: 'choose' })}>Back</button>
      </div>
    )
  }
  if (mode.kind === 'started') {
    return (
      <div>
        <p className="font-semibold">{mode.name} is ready. You're the host.</p>
        <p className="mt-1 mb-4 text-sm text-muted">Share this code so friends can join. You can find it again on the group page.</p>
        <CodeDisplay code={mode.code} groupName={mode.name} />
        <button type="button" className="btn btn-primary mt-5 w-full" onClick={() => onDone?.()}>Done</button>
      </div>
    )
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <ChoiceButton icon={<Users className="size-5" aria-hidden />} title="Join with a code" hint="A friend gave you a group code." onClick={() => setMode({ kind: 'join' })} />
      <ChoiceButton icon={<Plus className="size-5" aria-hidden />} title="Start a group" hint="Host your own and invite friends." onClick={() => setMode({ kind: 'start' })} />
    </div>
  )
}

function ChoiceButton({ icon, title, hint, onClick }: { icon: ReactNode; title: string; hint: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={title} className="flex items-start gap-3 rounded-2xl bg-raised p-4 text-left transition-colors hover:bg-line">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-ball text-ink">{icon}</span>
      <span>
        <span className="block font-extrabold">{title}</span>
        <span className="mt-0.5 block text-sm text-muted">{hint}</span>
      </span>
    </button>
  )
}

/** Dashboard card while you have no group. */
export function FindGroupCard({ reason }: { reason?: string }) {
  const groups = useMyGroups()
  if (!groups || groups.length) return null
  return (
    <section className="mt-6 rounded-[var(--radius-panel)] border border-accent/40 bg-surface p-5" aria-labelledby="find-group-title">
      <h2 id="find-group-title" className="text-lg font-extrabold">Find your group</h2>
      <p className="mt-1 mb-4 text-sm text-muted">{reason ?? 'Join friends with their code, or start your own group. Scoring happens inside a group.'}</p>
      <GroupChoice />
    </section>
  )
}

/** Pops up once per visit while you have no group; ✕ or "Not now" to skip. */
export function GroupChoiceSheet() {
  const groups = useMyGroups()
  const [open, setOpen] = useState(() => sessionStorage.getItem(DISMISSED_KEY) !== '1')
  const close = () => {
    sessionStorage.setItem(DISMISSED_KEY, '1')
    setOpen(false)
  }
  if (!groups) return null
  const show = open && groups.length === 0
  return (
    <Sheet open={show} onClose={close} title="Join or start a group">
      <p className="mb-4 text-muted">Play with your friends: join their group with a code, or start one and share yours.</p>
      <GroupChoice onDone={() => setOpen(false)} />
      <button type="button" onClick={close} className="btn btn-ghost mt-3 w-full">Not now</button>
    </Sheet>
  )
}

const joinLink = (code: string) => `${location.origin}/join/${encodeURIComponent(code)}`

/** Share the join link (copy where the phone can't share). */
function ShareLink({ code, groupName }: { code: string; groupName: string }) {
  const toast = useToast()
  async function share() {
    const url = joinLink(code)
    if (navigator.share) {
      await navigator.share({ title: `Join ${groupName} on PICKLE`, url }).catch(() => {})
      return
    }
    await navigator.clipboard?.writeText(url)
    toast('Link copied')
  }
  return <Button size="md" icon={Share2} onClick={share}>Share link</Button>
}

/** Members can reveal, copy and share their group's code. */
/** Invite players with the group code. `bare` drops the card and heading (inside the Invite sheet); a known `code` shows at once. */
export function GroupCodeCard({ group, code: known = null, bare = false }: { group: GroupRow; code?: string | null; bare?: boolean }) {
  const [code, setCode] = useState<string | null>(known)
  const [error, setError] = useState<string | null>(null)
  async function reveal() {
    setError(null)
    const r = await auth.groupCode(group.id)
    if (r.ok) setCode(r.value)
    else setError(r.error)
  }
  return (
    <section className={bare ? '' : 'mt-5 rounded-2xl bg-surface p-4'} aria-labelledby={bare ? undefined : 'invite-title'}>
      {!bare && <h2 id="invite-title" className="font-extrabold">Invite players</h2>}
      {!code ? (
        <>
          <p className="mt-1 text-sm text-muted">Share the code so friends can join {group.name}.</p>
          <button type="button" onClick={reveal} className="btn btn-light mt-3">Show group code</button>
        </>
      ) : (
        <div className="mt-3 grid justify-items-start gap-3">
          <InviteQr url={joinLink(code)} groupName={group.name} />
          <p className="text-sm break-all text-muted">{joinLink(code)}</p>
          <ShareLink code={code} groupName={group.name} />
          <CodeDisplay code={code} groupName={group.name} />
        </div>
      )}
      {error && <p className="mt-2 text-sm font-medium text-fault" role="alert">{error}</p>}
    </section>
  )
}
