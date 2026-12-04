import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMyGroups } from '../app/groups'
import { matchNo } from '../app/hooks'
import { usePlayerGroups, usePlayerHistory, useOverall } from '../app/overallHooks'
import { useSession } from '../app/session'
import { Avatar } from '../components/Avatar'
import { Form } from '../components/Form'
import { db } from '../db/schema'
import { bestPartners, headToHead, rivals, type ProfileMatch } from '../domain/profile'
import type { Result } from '../domain/stats'
import type { TeamId } from '../domain/types'
import { HISTORY_PAGE, overall, type HistoryItem } from '../sync/overall'

type Who = { display_name: string; avatar: string }

const sideOf = (pid: string, item: HistoryItem): TeamId | null =>
  item.roster.find((r) => r.player_id === pid)?.team ?? null

const toProfileMatch = (item: HistoryItem): ProfileMatch => ({
  id: item.match.id,
  finished_at: item.match.finished_at ?? '',
  winner: item.match.winner as TeamId,
  teams: {
    A: item.roster.filter((r) => r.team === 'A').map((r) => r.player_id),
    B: item.roster.filter((r) => r.team === 'B').map((r) => r.player_id),
  },
})

export function PlayerProfilePage() {
  const { id = '' } = useParams()
  const { playerId: me } = useSession()
  const local = useLiveQuery(() => db.players.get(id), [id], null)
  const board = useOverall()
  const history = usePlayerHistory(id)
  const groups = usePlayerGroups(id)
  const myGroups = useMyGroups()
  const [older, setOlder] = useState<{ id: string; items: HistoryItem[]; done: boolean }>({ id, items: [], done: false })
  const [loading, setLoading] = useState(false)
  const localMatchIds = useLiveQuery(async () => new Set(await db.matches.toCollection().primaryKeys()), [], new Set<string>())

  if (local === null || !board || !history) return null

  const extra = older.id === id ? older : { id, items: [], done: false }
  const items = [...(history.data ?? []), ...extra.items]
  const entryIndex = board.data?.findIndex((e) => e.player.id === id) ?? -1
  const entry = entryIndex >= 0 ? board.data![entryIndex] : undefined

  // Names for everyone in the loaded history (players not on this device too).
  const names = new Map<string, Who>()
  for (const it of items) for (const r of it.roster) names.set(r.player_id, { display_name: r.display_name, avatar: r.avatar })
  const who: Who | undefined = local ?? entry?.player ?? names.get(id)

  if (!who) {
    return (
      <div>
        <BackLink />
        <p className="mt-4 font-semibold">{history.stale ? 'Connect to see this player.' : "We couldn't find this player."}</p>
      </div>
    )
  }

  const nameOf = (pid: string) => names.get(pid)?.display_name ?? '?'
  const ms = items.filter((it) => it.match.winner).map(toProfileMatch)
  const vs = me && me !== id ? headToHead(me, id, ms) : null
  const met = vs && vs.with.wins + vs.with.losses + vs.against.wins + vs.against.losses > 0
  const partners = bestPartners(id, ms)
  const rivalList = rivals(id, ms).slice(0, 5)
  const lastPage = extra.items.length ? extra : { done: (history.data?.length ?? 0) < HISTORY_PAGE }
  const myGroupIds = new Set(myGroups?.map((g) => g.id))

  async function loadMore() {
    const before = items.at(-1)?.match.finished_at
    if (!before) return
    setLoading(true)
    const page = await overall.fetchPlayerHistory(id, before).catch(() => null)
    setLoading(false)
    const got = page?.data ?? []
    setOlder({ id, items: [...extra.items, ...got], done: got.length < HISTORY_PAGE })
  }

  const streak = entry?.streak ?? 0

  return (
    <div>
      <BackLink />
      <div className="mt-4 flex items-center gap-4">
        <Avatar avatar={who.avatar} size="lg" />
        <div className="min-w-0">
          <h1 className="display truncate text-5xl">{who.display_name}</h1>
          <p className="mt-1 text-sm font-semibold text-muted">
            {entry ? `#${entryIndex + 1} overall · ` : 'Not ranked yet · '}PickleRank{' '}
            <span className="numeric text-chalk" aria-label={`PickleRank ${entry?.rating ?? 1000}`}>{entry?.rating ?? 1000}</span>
          </p>
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-3 gap-2">
        <Tile label="W–L" value={entry ? `${entry.wins}–${entry.losses}` : '0–0'} />
        <Tile label="Win rate" value={entry && entry.wins + entry.losses ? `${Math.round((entry.wins / (entry.wins + entry.losses)) * 100)}%` : '—'} />
        <Tile label="Streak" value={streak ? `${streak > 0 ? 'W' : 'L'}${Math.abs(streak)}` : '—'} />
      </dl>
      {entry && entry.form.length > 0 && (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted">Form <Form form={[...entry.form].reverse() as Result[]} /></p>
      )}

      {met && vs && (
        <section aria-label={`You vs ${who.display_name}`} className="mt-6 rounded-[var(--radius-panel)] bg-ball p-5 text-court">
          <h2 className="display text-3xl">You vs {who.display_name}</h2>
          <dl className="mt-3 grid grid-cols-2 gap-3">
            <VsStat label="Together" rec={vs.with} />
            <VsStat label="Against" rec={vs.against} />
          </dl>
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-2 text-sm font-bold text-muted">Groups</h2>
        {!groups?.data ? (
          <p className="text-sm text-muted">{groups?.stale ? 'Connect to see their groups.' : '…'}</p>
        ) : groups.data.length === 0 ? (
          <p className="text-sm text-muted">Not in a group yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {groups.data.map((g) => {
              const inner = (
                <>
                  <span className="min-w-0 flex-1 truncate font-bold">{g.name}</span>
                  <span className="numeric text-sm font-bold text-muted">{g.rank ? `#${g.rank}` : 'Not ranked yet'}</span>
                </>
              )
              return (
                <li key={g.groupId}>
                  {myGroupIds.has(g.groupId) ? (
                    <Link to={`/groups/${g.groupId}`} className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3 hover:bg-raised">{inner}</Link>
                  ) : (
                    <div className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3">{inner}</div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2 className="mb-2 text-sm font-bold text-muted">Match history</h2>
        {items.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line p-5 text-sm text-muted">
            {history.stale && !history.data ? 'Connect to see their matches.' : 'No finished matches yet.'}
          </p>
        ) : (
          <>
            <ul className="flex flex-col gap-2">
              {items.map((it) => (
                <li key={it.match.id}>
                  <HistoryRow item={it} pid={id} nameOf={nameOf} linked={localMatchIds.has(it.match.id)} />
                </li>
              ))}
            </ul>
            {!lastPage.done && (
              <button className="btn btn-ghost mt-3 w-full" onClick={loadMore} disabled={loading}>
                {loading ? 'Loading…' : 'Load more'}
              </button>
            )}
          </>
        )}
      </section>

      <PeopleList title="Best partners" empty="Play 3 games with the same partner to see this."
        rows={partners.map((p) => ({ id: p.partnerId, wins: p.wins, losses: p.losses }))} names={names} />
      <PeopleList title="Rivals" empty="No opponents yet."
        rows={rivalList.map((r) => ({ id: r.opponentId, wins: r.wins, losses: r.losses }))} names={names} />
    </div>
  )
}

function BackLink() {
  return (
    <Link to="/rankings" className="inline-flex min-h-11 items-center gap-2 font-semibold text-muted">
      <ArrowLeft className="size-5" aria-hidden /> Rankings
    </Link>
  )
}

/** One finished match from `pid`'s side: result, opponents, group, score, rating change. */
export function HistoryRow({ item, pid, nameOf, linked }: { item: HistoryItem; pid: string; nameOf: (id: string) => string; linked: boolean }) {
  const { match } = item
  const side = sideOf(pid, item) ?? 'A'
  const opp: TeamId = side === 'A' ? 'B' : 'A'
  const won = match.winner === side
  const delta = item.delta
  const opponents = item.roster.filter((r) => r.team === opp).sort((a, b) => a.position - b.position).map((r) => nameOf(r.player_id)).join(' + ')
  const body = (
    <>
      <span className={`grid size-8 place-items-center rounded-lg text-sm font-black ${won ? 'bg-pickle text-court' : 'bg-raised text-muted'}`}>{won ? 'W' : 'L'}</span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold uppercase">vs {opponents}</span>
        <span className="flex gap-2 text-xs text-muted">
          <span className="truncate font-semibold">{item.groupName || 'Former group'}</span>
          <span className="numeric">Match {matchNo(match.number)} · {side === 'A' ? match.score_a : match.score_b}–{side === 'A' ? match.score_b : match.score_a}</span>
        </span>
      </span>
      {delta !== null ? (
        <span className={`numeric font-extrabold ${delta >= 0 ? 'text-ball' : 'text-muted'}`}>{delta >= 0 ? '+' : '−'}{Math.abs(delta)}</span>
      ) : <span />}
    </>
  )
  const cls = 'grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-2xl bg-surface px-4 py-3'
  return linked ? <Link to={`/matches/${match.id}`} className={`${cls} hover:bg-raised`}>{body}</Link> : <div className={cls}>{body}</div>
}

function PeopleList({ title, empty, rows, names }: { title: string; empty: string; rows: { id: string; wins: number; losses: number }[]; names: Map<string, Who> }) {
  return (
    <section className="mt-8">
      <h2 className="mb-2 text-sm font-bold text-muted">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((r) => (
            <li key={r.id}>
              <Link to={`/players/${r.id}`} className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3 hover:bg-raised">
                <Avatar avatar={names.get(r.id)?.avatar ?? '?'} size="sm" />
                <span className="min-w-0 flex-1 truncate font-bold uppercase">{names.get(r.id)?.display_name ?? '?'}</span>
                <span className="numeric text-sm font-bold text-muted">{r.wins}–{r.losses}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function VsStat({ label, rec }: { label: string; rec: { wins: number; losses: number } }) {
  return (
    <div>
      <dt className="text-xs font-bold opacity-70">{label}</dt>
      <dd className="display numeric text-4xl">{rec.wins}–{rec.losses}</dd>
    </div>
  )
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-surface px-4 py-3">
      <dt className="text-xs font-semibold text-muted">{label}</dt>
      <dd className="display numeric mt-1 text-4xl">{value}</dd>
    </div>
  )
}
