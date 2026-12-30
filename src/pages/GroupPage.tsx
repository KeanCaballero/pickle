import { Button, IconButton, PageHeader, Tabs } from '../ui'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Share2, UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { auth } from '../app/auth'
import { GroupCodeCard } from '../app/groups'
import { GroupGames } from '../components/GameBits'
import { GroupHallOfFame } from '../components/GroupHallOfFame'
import { usePlayersById } from '../app/hooks'
import { useKudos } from '../app/kudos'
import { useGroupLeague } from '../app/league'
import { useSession } from '../app/session'
import { Avatar } from '../components/Avatar'
import { MatchCard } from '../components/MatchCard'
import { MonthlyChallengesCard } from '../components/MonthlyChallengesCard'
import { LazyShareCardSheet } from '../components/lazySheets'
import { Sheet } from '../components/Sheet'
import { GroupTournaments } from '../components/TournamentBits'
import { db } from '../db/schema'
import { bestDuos } from '../domain/profile'
import { buildBestDuoCard, type ShareCardPayload } from '../domain/shareCard'
import { GroupBoard } from './RankingsPage'

type TabId = 'rankings' | 'games' | 'matches' | 'tournaments' | 'members'
type Confirm =
  | { kind: 'leave' }
  | { kind: 'remove' | 'make_host'; playerId: string; name: string }
  | { kind: 'reset_code' }
  | { kind: 'rename' }

export function GroupPage() {
  const { id = '' } = useParams()
  const { playerId: me } = useSession()
  const { summaryFor } = useKudos()
  const group = useLiveQuery(() => db.groups.get(id), [id], null)
  const data = useGroupLeague(id)
  const [tab, setTab] = useState<TabId>('rankings')
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [newCode, setNewCode] = useState<string | null>(null)
  const [inviting, setInviting] = useState(false)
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
    if (c.kind === 'reset_code' && r.value.code) {
      setNewCode(r.value.code)
      setInviting(true)
    }
  }

  return (
    <div>
      <PageHeader title={group.name} back={{ to: '/groups', label: 'Groups' }}
        action={mine && <Button variant="quiet" size="md" icon={UserPlus} className="shrink-0 px-4" onClick={() => setInviting(true)}>Invite</Button>} />
      <p className="text-[0.8125rem] font-semibold text-muted">
        {members.length} {members.length === 1 ? 'member' : 'members'} · {league.completed.length} {league.completed.length === 1 ? 'match' : 'matches'}
      </p>

      <Sheet open={inviting} onClose={() => setInviting(false)} title="Invite players">
        {inviting && (
          <>
            {newCode && <p className="mb-3 text-[0.9375rem] text-muted">New code. The old code no longer works.</p>}
            <GroupCodeCard key={newCode ?? 'code'} group={group} code={newCode} bare />
          </>
        )}
      </Sheet>

      <div className="mt-5">
        <Tabs label="Group" idPrefix="group" value={tab} onChange={(t) => setTab(t as TabId)}
          tabs={[{ id: 'rankings', label: 'Rankings' }, { id: 'games', label: 'Games' }, { id: 'matches', label: 'Matches' }, { id: 'tournaments', label: 'Tournaments' }, { id: 'members', label: 'Members' }]} />
      </div>

      <div role="tabpanel" id={`group-panel-${tab}`} aria-labelledby={`group-${tab}`}>
      <div key={tab} className="pk-stage-item">
      {tab === 'rankings' && <GroupBoard groupId={id} />}
      {tab === 'rankings' && <BestDuos duos={bestDuos(league.completed.map((c) => c.rated))} nameOf={nameOf} groupName={group.name} />}
      {tab === 'rankings' && <GroupHallOfFame league={league} />}
      {tab === 'rankings' && me && (
        <MonthlyChallengesCard
          playerId={me}
          kudosReceived={summaryFor(me).total}
          matches={league.completed.map(({ match, rated }) => ({
            finished_at: rated.finished_at,
            winner: rated.winner,
            teamA: rated.teams.A,
            teamB: rated.teams.B,
            scoreA: match.score_a,
            scoreB: match.score_b,
          }))}
        />
      )}
      {tab === 'matches' && <GroupMatches groupId={id} />}
      {tab === 'games' && <GroupGames groupId={id} />}
      {tab === 'tournaments' && <GroupTournaments groupId={id} nameOf={nameOf} />}
      {tab === 'members' && (
        <section className="mt-4">
          <ul className="flex flex-col gap-2">
            {members.map((m) => (
              <li key={m.player_id} className="pk-card-hover flex flex-wrap items-center gap-3 rounded-2xl bg-surface px-4 py-3">
                <Link to={`/players/${m.player_id}`} className="pressable flex min-w-0 flex-1 items-center gap-3">
                  <Avatar avatar={m.player.avatar} size="sm" />
                  <span className="truncate font-bold">{m.player.display_name}</span>
                  {m.role === 'host' && <span className="rounded-full bg-raised px-2 py-0.5 text-xs font-bold">Host</span>}
                </Link>
                {isHost && m.player_id !== me && (
                  <span className="flex gap-1">
                    {m.role !== 'host' && (
                      <button className="btn btn-ghost min-h-11 px-3 text-xs" aria-label={`Make ${m.player.display_name} host`}
                        onClick={() => setConfirm({ kind: 'make_host', playerId: m.player_id, name: m.player.display_name })}>
                        Make host
                      </button>
                    )}
                    <button className="btn btn-ghost min-h-11 px-3 text-xs" aria-label={`Remove ${m.player.display_name}`}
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
      </div>
      </div>

      {notice && <p className="pk-text-swap mt-4 text-sm font-medium text-fault" role="alert">{notice}</p>}
      {mine && <button className="btn btn-ghost mt-8 w-full text-fault" onClick={askLeave}>Leave group</button>}

      <ConfirmSheet confirm={confirm} groupName={group.name} onCancel={() => setConfirm(null)} onConfirm={run} />
    </div>
  )
}

/** Pairs with 3+ games together in this group, best win rate first (M6). */
function BestDuos({ duos, nameOf, groupName }: { duos: ReturnType<typeof bestDuos>; nameOf: (id: string) => string; groupName: string }) {
  const [shareCard, setShareCard] = useState<ShareCardPayload | null>(null)
  return (
    <section aria-label="Best duos" className="mt-8">
      <h2 className="mb-2 text-sm font-bold text-muted">Best duos</h2>
      {duos.length === 0 ? (
        <p className="text-sm text-muted">Pairs show up here after 3 games together.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {duos.map((d, i) => {
            const pair = d.players.map(nameOf).sort((a, b) => a.localeCompare(b))
            return (
              <li key={d.players.join('|')} className="pk-card-hover flex items-center gap-3 rounded-2xl bg-surface px-4 py-3">
                <span className="numeric w-6 text-sm font-bold text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate font-bold">{pair.join(' + ')}</span>
                <span className="numeric text-sm text-muted">{Math.round((d.wins / d.played) * 100)}%</span>
                <span className="numeric w-12 text-right font-extrabold">{d.wins}–{d.losses}</span>
                <IconButton
                  icon={Share2}
                  label={`Share ${pair.join(' and ')} duo`}
                  onClick={() =>
                    setShareCard(
                      buildBestDuoCard({
                        playerA: pair[0] ?? '?',
                        playerB: pair[1] ?? '?',
                        wins: d.wins,
                        losses: d.losses,
                        groupName,
                      }),
                    )
                  }
                />
              </li>
            )
          })}
        </ol>
      )}
      <LazyShareCardSheet card={shareCard} onClose={() => setShareCard(null)} />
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
    <Link to="/groups" className="pressable inline-flex min-h-11 items-center gap-2 rounded-full pr-3 font-semibold text-muted hover:text-text">
      <ArrowLeft className="size-5" aria-hidden /> Groups
    </Link>
  )
}
