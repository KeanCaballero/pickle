import { Link } from 'react-router-dom'
import { useLeague } from '../app/league'
import { FindGroupCard } from '../app/groups'
import { useSession } from '../app/session'
import { Avatar } from '../components/Avatar'
import { Form } from '../components/Form'

export function RankingsPage() {
  const league = useLeague()
  const { playerId } = useSession()
  if (!league) return null

  return (
    <div>
      <div className="flex items-end justify-between">
        <h1 className="display text-6xl">Rankings</h1>
        <p className="pb-1 text-sm font-semibold text-muted">{league.ranked.length} ranked</p>
      </div>

      <FindGroupCard reason="Join or start a group to see its rankings." />
      {league.ranked.length === 0 ? (
        <div className="mt-6 rounded-[var(--radius-panel)] border border-dashed border-line p-6">
          <p className="font-semibold">No one is ranked yet.</p>
          <p className="mt-1 text-sm text-muted">Finish a match and PickleRank starts counting. Everyone begins at 1000.</p>
          <Link to="/matches/new" className="btn btn-light mt-4">Start a match</Link>
        </div>
      ) : (
        <ol className="mt-6 flex flex-col gap-2">
          {league.ranked.map(({ player, rating, record }, i) => {
            const top = i === 0
            const me = player.id === playerId
            return (
              <li key={player.id}>
                <Link
                  to={`/players/${player.id}`}
                  className={`grid grid-cols-[1.75rem_auto_1fr_auto] items-center gap-3 rounded-2xl px-4 py-3 ${top ? 'bg-ball text-court' : 'bg-surface hover:bg-raised'} ${me && !top ? 'ring-1 ring-ball/60' : ''}`}
                >
                  <span className="display numeric text-3xl">{i + 1}</span>
                  <Avatar avatar={player.avatar} />
                  <span className="min-w-0">
                    <span className="block truncate font-extrabold uppercase">{player.display_name}{me && <span className="sr-only"> (you)</span>}</span>
                    <span className="mt-0.5 flex items-center gap-2">
                      <span className={`numeric text-sm ${top ? 'opacity-70' : 'text-muted'}`}>{record.wins}–{record.losses}</span>
                      <Form form={record.form} />
                    </span>
                  </span>
                  <span className="display numeric text-4xl" aria-label={`PickleRank ${rating}`}>{rating}</span>
                </Link>
              </li>
            )
          })}
        </ol>
      )}

      {league.unranked.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-sm font-bold text-muted">Not ranked yet</h2>
          <ul className="flex flex-wrap gap-2">
            {league.unranked.map((p) => (
              <li key={p.id}>
                <Link to={`/players/${p.id}`} className="flex items-center gap-2 rounded-full bg-surface py-1 pr-4 pl-1 text-sm font-bold uppercase hover:bg-raised">
                  <Avatar avatar={p.avatar} size="sm" /> {p.display_name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
