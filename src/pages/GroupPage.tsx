import { PageHeader } from '../ui'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { auth } from '../app/auth'
import { CodeDisplay, GroupCodeCard } from '../app/groups'
import { usePlayersById } from '../app/hooks'
import { useGroupLeague } from '../app/league'
import { useSession } from '../app/session'
import { Avatar } from '../components/Avatar'
import { MatchCard } from '../components/MatchCard'
import { Sheet } from '../components/Sheet'
import { GroupTournaments } from '../components/TournamentBits'
import { db } from '../db/schema'
import { bestDuos } from '../domain/profile'
import { GroupBoard } from './RankingsPage'

type TabId = 'rankings' | 'matches' | 'tournaments' | 'members'
type Confirm =
  | { kind: 'leave' }
  | { kind: 'remove' | 'make_host'; playerId: string; name: string }
  | { kind: 'reset_code' }
  | { kind: 'rename' }

export function GroupPage() {
  const { id = '' } = useParams()
  const { playerId: me } = useSession()
  const group = useLiveQuery(() => db.groups.get(id), [id], null)
  const data = useGroupLeague(id)
  const [tab, setTab] = useState<TabId>('rankings')
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [newCode, setNewCode] = useState<string | null>(null)
  const navigate = useNavigate()

  if (group === null || !data) return null
  if (!group) {
    return (
      <div>
        <BackLink />
        <p className="mt-4 font-semibold">This group isn't on this device. You may have left it.</p>
      </div>
    )
  }

  const { league, members } = data
  const mine = members.find((m) => m.player_id === me)
  const isHost = mine?.role === 'host'
  const hosts = members.filter((m) => m.role === 'host').length
  const duo = bestDuos(league.completed.map((c) => c.rated))[0]
  const nameOf = (pid: string) => league.players.find((p) => p.id === pid)?.display_name ?? '?'

  function askLeave() {
    setNotice(null)
    if (isHost && hosts === 1 && members.length > 1) return setNotice('Make someone else host first.')
    setConfirm({ kind: 'leave' })
  }

  async function run(c: Confirm, extra?: { name?: string }) {
    const r =
      c.kind === 'leave' ? await auth.manageGroup(id, 'leave')
      : c.kind === 'remove' ? await auth.manageGroup(id, 'remove_member', { player_id: c.playerId })
      : c.kind === 'make_host' ? await auth.manageGroup(id, 'make_host', { player_id: c.playerId })
      : c.kind === 'reset_code' ? await auth.manageGroup(id, 'reset_code')
      : await auth.manageGroup(id, 'rename', { name: extra?.name })
    setConfirm(null)
    if (!r.ok) return setNotice(r.error)
    setNotice(null)
    if (c.kind === 'leave') return navigate('/home')
    if (c.kind === 'reset_code' && r.value.code) setNewCode(r.value.code)
  }

  return (
    <div>
      <PageHeader title={group.name} back={{ to: '/groups', label: 'Groups' }} />
      <p className="mt-1 text-sm font-semibold text-muted">
        {members.length} {members.length === 1 ? 'member' : 'members'} · {league.completed.length} {league.completed.length === 1 ? 'match' : 'matches'}
      </p>

      {duo && (
        <section className="mt-5 rounded-[var(--radius-panel)] bg-ball p-5 text-ink">
          <h2 className="text-xs font-bold opacity-70">Best duo</h2>
          <p className="display mt-1 text-3xl">{duo.players.map(nameOf).join(' + ')}</p>
          <p className="numeric mt-1 text-sm font-bold">{duo.wins}–{duo.losses}</p>
        </section>
      )}

      {mine && (newCode ? (
        <section className="mt-5 rounded-2xl bg-surface p-4">
          <h2 className="font-extrabold">New group code</h2>
          <p className="mt-1 mb-3 text-sm text-muted">The old code no longer works.</p>
          <CodeDisplay code={newCode} groupName={group.name} />
        </section>
      ) : <GroupCodeCard group={group} />)}

      <div role="tablist" aria-label="Group" className="mt-6 grid grid-cols-4 gap-1 rounded-full bg-surface p-1">
        {(['Rankings', 'Matches', 'Tournaments', 'Members'] as const).map((label) => {
          const t = label.toLowerCase() as TabId
          return (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`min-h-11 rounded-full text-xs font-extrabold sm:text-sm ${tab === t ? 'bg-chalk text-court' : 'text-muted'}`}>
              {label}
            </button>
          )
        })}
      </div>

      {tab === 'rankings' && <GroupBoard groupId={id} />}
      {tab === 'rankings' && <BestDuos duos={bestDuos(league.completed.map((c) => c.rated))} nameOf={nameOf} />}
      {tab === 'matches' && <GroupMatches groupId={id} />}
      {tab === 'tournaments' && <GroupTournaments groupId={id} nameOf={nameOf} />}
      {tab === 'members' && (
        <section className="mt-4">
          <ul className="flex flex-col gap-2">
            {members.map((m) => (
              <li key={m.player_id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface px-4 py-3">
                <Link to={`/players/${m.player_id}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar avatar={m.player.avatar} size="sm" />
                  <span className="truncate font-bold">{m.player.display_name}</span>
                  {m.role === 'host' && <span className="rounded-full bg-raised px-2 py-0.5 text-xs font-bold">Host</span>}
                </Link>
                {isHost && m.player_id !== me && (
                  <span className="flex gap-1">
                    {m.role !== 'host' && (
                      <button className="btn btn-ghost min-h-9 px-3 text-xs" aria-label={`Make ${m.player.display_name} host`}
                        onClick={() => setConfirm({ kind: 'make_host', playerId: m.player_id, name: m.player.display_name })}>
                        Make host
                      </button>
                    )}
                    <button className="btn btn-ghost min-h-9 px-3 text-xs" aria-label={`Remove ${m.player.display_name}`}
                      onClick={() => setConfirm({ kind: 'remove', playerId: m.player_id, name: m.player.display_name })}>
                      Remove
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
          {isHost && (
            <div className="mt-4 flex flex-wrap gap-2">
              <button className="btn btn-ghost" onClick={() => setConfirm({ kind: 'rename' })}>Rename group</button>
              <button className="btn btn-ghost" onClick={() => setConfirm({ kind: 'reset_code' })}>Reset code</button>
            </div>
          )}
        </section>
      )}

      {notice && <p className="mt-4 text-sm font-medium text-fault" role="alert">{notice}</p>}
      {mine && <button className="btn btn-ghost mt-8 w-full text-fault" onClick={askLeave}>Leave group</button>}

      <ConfirmSheet confirm={confirm} groupName={group.name} onCancel={() => setConfirm(null)} onConfirm={run} />
    </div>
  )
}

/** Pairs with 3+ games together in this group, best win rate first (M6). */
function BestDuos({ duos, nameOf }: { duos: ReturnType<typeof bestDuos>; nameOf: (id: string) => string }) {
  return (
    <section aria-label="Best duos" className="mt-8">
      <h2 className="mb-2 text-sm font-bold text-muted">Best duos</h2>
      {duos.length === 0 ? (
        <p className="text-sm text-muted">Pairs show up here after 3 games together.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {duos.map((d, i) => (
            <li key={d.players.join('|')} className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3">
              <span className="numeric w-6 text-sm font-bold text-muted">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate font-bold">{d.players.map(nameOf).sort((a, b) => a.localeCompare(b)).join(' + ')}</span>
              <span className="numeric text-sm text-muted">{Math.round((d.wins / d.played) * 100)}%</span>
              <span className="numeric w-12 text-right font-extrabold">{d.wins}–{d.losses}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

function ConfirmSheet({ confirm, groupName, onCancel, onConfirm }: {
  confirm: Confirm | null
  groupName: string
  onCancel: () => void
  onConfirm: (c: Confirm, extra?: { name?: string }) => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState(groupName)
  const go = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!confirm || busy) return
    setBusy(true)
    await onConfirm(confirm, { name })
    setBusy(false)
  }
  const copy = !confirm ? null
    : confirm.kind === 'leave' ? { title: `Leave ${groupName}?`, body: 'Your matches stay in your history. You can rejoin with the code.', button: 'Leave' }
    : confirm.kind === 'remove' ? { title: `Remove ${confirm.name}?`, body: 'Their matches stay. They can rejoin with the code.', button: 'Remove' }
    : confirm.kind === 'make_host' ? { title: `Make ${confirm.name} host?`, body: 'Hosts can rename the group, reset its code and manage members.', button: 'Make host' }
    : confirm.kind === 'reset_code' ? { title: 'Reset the code?', body: 'The old code stops working. Members stay in the group.', button: 'Reset code' }
    : { title: 'Rename group', body: '', button: 'Save' }

  return (
    <Sheet open={!!confirm} onClose={onCancel} title={copy?.title ?? ''}>
      {confirm?.kind === 'rename' ? (
        <form onSubmit={go}>
          <label htmlFor="rename" className="label mb-2 block">Group name</label>
          <input id="rename" className="field w-full" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn btn-primary mt-4 w-full" disabled={busy || !name.trim()}>{busy ? 'Saving…' : 'Save'}</button>
        </form>
      ) : (
        <>
          <p className="text-muted">{copy?.body}</p>
          <button className="btn btn-primary mt-5 w-full" disabled={busy} onClick={() => go()}>{copy?.button}</button>
        </>
      )}
      <button type="button" className="btn btn-ghost mt-2 w-full" onClick={onCancel}>Cancel</button>
    </Sheet>
  )
}

function GroupMatches({ groupId }: { groupId: string }) {
  const { playerId } = useSession()
  const players = usePlayersById()
  const data = useLiveQuery(async () => {
    const matches = (await db.matches.where('group_id').equals(groupId).toArray())
      .sort((a, b) => (b.finished_at ?? b.created_at).localeCompare(a.finished_at ?? a.created_at))
    const ids = new Set(matches.map((m) => m.id))
    const roster = (await db.match_players.toArray()).filter((r) => ids.has(r.match_id))
    return { matches, roster }
  }, [groupId])
  if (!data) return null
  if (data.matches.length === 0) return <p className="mt-4 rounded-2xl border border-dashed border-line p-5 text-sm text-muted">No matches in this group yet.</p>
  return (
    <ul className="mt-4 flex flex-col gap-2">
      {data.matches.map((m) => (
        <li key={m.id}><MatchCard match={m} roster={data.roster.filter((r) => r.match_id === m.id)} players={players} meId={playerId} /></li>
      ))}
    </ul>
  )
}

function BackLink() {
  return (
    <Link to="/groups" className="inline-flex min-h-11 items-center gap-2 font-semibold text-muted">
      <ArrowLeft className="size-5" aria-hidden /> Groups
    </Link>
  )
}
