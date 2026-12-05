import { ArrowLeftRight } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FindGroupCard, useMyGroups } from '../app/groups'
import { useSession } from '../app/session'
import { Avatar } from '../components/Avatar'
import { startMatch } from '../db/repo'
import { db, type PlayerRow } from '../db/schema'
import type { MatchFormat, TeamId } from '../domain/types'

const LAST_GROUP_KEY = 'pickle.last-group'

/**
 * Pick teams by hand (Roulette at /matches/new does it for you).
 * Tap players to put them on Team A, then Team B. The first player listed on
 * each team starts in the right court and serves first for that team.
 */
export function PickTeamsPage() {
  const { playerId } = useSession()
  const myGroups = useMyGroups()
  const [picked, setPicked] = useState<string | null>(() => localStorage.getItem(LAST_GROUP_KEY))
  // The remembered group only counts while you're still in it.
  const groupId = myGroups?.some((g) => g.id === picked) ? picked! : myGroups?.[0]?.id
  const players = useLiveQuery(
    async () => {
      if (!groupId) return []
      const ids = (await db.group_members.where('group_id').equals(groupId).toArray()).map((m) => m.player_id)
      const rows = (await db.players.bulkGet(ids)).filter((p): p is PlayerRow => !!p)
      return rows.sort((a, b) => a.display_name.localeCompare(b.display_name))
    },
    [groupId],
    [] as PlayerRow[],
  )
  const [format, setFormat] = useState<MatchFormat>('doubles')
  const [target, setTarget] = useState(11)
  const [teams, setTeams] = useState<Record<TeamId, string[]>>({ A: [], B: [] })
  const navigate = useNavigate()

  const size = format === 'doubles' ? 2 : 1
  const ready = teams.A.length === size && teams.B.length === size

  function toggle(id: string) {
    setTeams((t) => {
      if (t.A.includes(id)) return { A: t.A.filter((x) => x !== id), B: t.B.length < size ? [...t.B, id] : t.B }
      if (t.B.includes(id)) return { ...t, B: t.B.filter((x) => x !== id) }
      if (t.A.length < size) return { ...t, A: [...t.A, id] }
      if (t.B.length < size) return { ...t, B: [...t.B, id] }
      return t
    })
  }
  const swap = (team: TeamId) => setTeams((t) => ({ ...t, [team]: [...t[team]].reverse() }))
  const changeFormat = (f: MatchFormat) => {
    setFormat(f)
    setTeams({ A: [], B: [] })
  }

  const changeGroup = (id: string) => {
    setPicked(id)
    localStorage.setItem(LAST_GROUP_KEY, id)
    setTeams({ A: [], B: [] })
  }

  async function start() {
    if (!ready || !playerId || !groupId) return
    localStorage.setItem(LAST_GROUP_KEY, groupId)
    const m = await startMatch(db, { group_id: groupId, scorer_id: playerId, format, target_points: target, win_by: 2, teams })
    navigate(`/matches/${m.id}/score`)
  }

  const byId = new Map(players.map((p) => [p.id, p]))
  const needed = size * 2

  if (myGroups && myGroups.length === 0) {
    return (
      <div>
        <h1 className="display text-6xl">Pick teams</h1>
        <FindGroupCard reason="Join or start a group first: matches are played with your group's players." />
      </div>
    )
  }

  return (
    <div>
      <h1 className="display text-6xl">Pick teams</h1>

      {myGroups && myGroups.length > 1 && (
        <div className="mt-6">
          <label htmlFor="match-group" className="label mb-2 block">Which group?</label>
          <select id="match-group" className="field w-full" value={groupId ?? ''} onChange={(e) => changeGroup(e.target.value)}>
            {myGroups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>
      )}

      <div className="mt-6 grid grid-cols-2 gap-2 rounded-full bg-surface p-1" role="radiogroup" aria-label="Format">
        {(['doubles', 'singles'] as const).map((f) => (
          <button key={f} role="radio" aria-checked={format === f} onClick={() => changeFormat(f)}
            className={`min-h-11 rounded-full text-sm font-extrabold uppercase ${format === f ? 'bg-chalk text-court' : 'text-muted'}`}>
            {f}
          </button>
        ))}
      </div>

      <div className="mt-4 flex items-center gap-3">
        <span className="text-sm font-semibold text-muted">Play to</span>
        {[11, 15, 21].map((n) => (
          <button key={n} aria-pressed={target === n} onClick={() => setTarget(n)}
            className={`display numeric min-h-11 min-w-14 rounded-xl text-2xl ${target === n ? 'bg-ball text-court' : 'bg-surface'}`}>
            {n}
          </button>
        ))}
        <span className="text-sm text-muted">win by 2</span>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3">
        {(['A', 'B'] as const).map((team) => (
          <section key={team} aria-label={`Team ${team}`} className={`rounded-[var(--radius-panel)] p-4 ${team === 'A' ? 'bg-ball text-court' : 'panel'}`}>
            <div className="flex items-center justify-between">
              <h2 className="display text-3xl">Team {team}</h2>
              {size === 2 && teams[team].length === 2 && (
                <button onClick={() => swap(team)} aria-label={`Swap Team ${team} starting server`} className="grid size-11 place-items-center rounded-full hover:bg-black/10">
                  <ArrowLeftRight className="size-5" aria-hidden />
                </button>
              )}
            </div>
            <ol className="mt-2 flex flex-col gap-1">
              {Array.from({ length: size }, (_, i) => {
                const p = byId.get(teams[team][i] ?? '')
                return (
                  <li key={i} className="flex min-h-9 items-center gap-2 font-bold uppercase">
                    {p ? <>{p.avatar} <span className="truncate">{p.display_name}</span></> : <span className="opacity-50">Empty</span>}
                    {i === 0 && p && <span className="ml-auto text-[0.625rem] font-bold opacity-70">SERVES</span>}
                  </li>
                )
              })}
            </ol>
          </section>
        ))}
      </div>

      <h2 className="mt-8 font-bold">Who's on court? <span className="font-normal text-muted">Pick {needed}</span></h2>
      {players.length < needed && (
        <p className="mt-2 text-sm text-muted">You need {needed} players with profiles for {format}. Share your group's code so friends can join.</p>
      )}
      <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {players.map((p) => {
          const team: TeamId | null = teams.A.includes(p.id) ? 'A' : teams.B.includes(p.id) ? 'B' : null
          return (
            <li key={p.id}>
              <button onClick={() => toggle(p.id)} aria-pressed={team !== null}
                className={`flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 text-left font-bold uppercase ${
                  team === 'A' ? 'bg-ball text-court' : team === 'B' ? 'bg-chalk text-court' : 'bg-surface'}`}>
                <Avatar avatar={p.avatar} size="sm" />
                <span className="truncate">{p.display_name}</span>
                {team && <span className="ml-auto text-xs">{team}</span>}
              </button>
            </li>
          )
        })}
      </ul>

      <button className="btn btn-primary mt-8 w-full" disabled={!ready} onClick={start}>
        Start match
      </button>
    </div>
  )
}
