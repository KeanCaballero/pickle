import { Undo2 } from 'lucide-react'
import { useMemo, useRef, useState, type Ref } from 'react'
import { useGroupLeague } from '../app/league'
import type { MatchRow, PlayerRow } from '../db/schema'
import { validRoster } from '../domain/rating'
import { passLine, previewRatings } from '../domain/ratingPreview'
import type { ScoreState } from '../domain/scoring'
import { Avatar } from './Avatar'
import { Button, Chip } from '../ui'

/** "Kean & Alex" — a side's names, in roster order. */
export const sideNames = (ids: string[], players: Map<string, PlayerRow>) =>
  ids.map((id) => players.get(id)?.display_name ?? 'Player').join(' & ')

/**
 * Shown on the score screen once the game is decided: the result, what it does to
 * each player's PickleRank in this group, and Save result. Nothing is saved until
 * Save result is tapped, so Undo last point can still take the game back.
 */
export function GameOverCard({ state, match, players, me, onSave, onUndo, saveRef, className = '' }: {
  state: ScoreState
  match: MatchRow
  players: Map<string, PlayerRow>
  me: string | null
  onSave: () => Promise<void>
  onUndo: () => void
  saveRef?: Ref<HTMLButtonElement>
  className?: string
}) {
  const winner = state.winner!
  const loser = winner === 'A' ? 'B' : 'A'
  const won = state.teams[winner]
  const group = useGroupLeague(match.group_id)
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)

  const preview = useMemo(() => {
    if (!group || !validRoster({ format: match.format, teams: state.teams })) return null
    return previewRatings(
      group.league.completed.map((c) => c.rated),
      { id: match.id, finished_at: new Date().toISOString(), teams: state.teams, winner },
    )
  }, [group, match.id, match.format, state.teams, winner])

  // The viewer's own row first, if they played.
  const rows = preview ? [...preview.rows].sort((a, b) => Number(b.playerId === me) - Number(a.playerId === me)) : []
  const name = (id: string) => players.get(id)?.display_name ?? 'Player'

  async function save() {
    if (busy.current) return // a double tap must finish the match once
    busy.current = true
    setSaving(true)
    await onSave()
  }

  return (
    <section role="region" aria-label="Game over" className={`rounded-[1.375rem] bg-surface p-4 shadow-[var(--pk-shadow)] ${className}`}>
      <p className="numeric text-lg font-semibold">
        {`${sideNames(won, players)} ${won.length > 1 ? 'win' : 'wins'} ${state.score[winner]}–${state.score[loser]}`}
      </p>
      {rows.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2" aria-label="PickleRank changes">
          {rows.map((r) => {
            const line = r.playerId === me ? passLine(preview!.rankAfter[r.playerId]!, preview!.passed[r.playerId]!.map(name)) : null
            return (
              <li key={r.playerId} className="flex flex-col">
                <span className="flex items-center gap-3">
                  <Avatar avatar={players.get(r.playerId)?.avatar ?? '?'} size="sm" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{r.playerId === me ? 'You' : name(r.playerId)}</span>
                  <span className="numeric text-sm text-muted">{r.before} → {r.after}</span>
                  <Chip tone={r.delta >= 0 ? 'win' : 'loss'} label={`PickleRank ${r.delta >= 0 ? 'up' : 'down'} ${Math.abs(r.delta)}`}>
                    {r.delta >= 0 ? '+' : '−'}{Math.abs(r.delta)}
                  </Chip>
                </span>
                {line && <span className="mt-1 pl-11 text-sm font-semibold text-accent">{line[0]!.toUpperCase() + line.slice(1)}</span>}
              </li>
            )
          })}
        </ul>
      )}
      <div className="mt-4 grid grid-cols-[auto_1fr] gap-2">
        <Button variant="quiet" icon={Undo2} disabled={saving} onClick={onUndo}>Undo last point</Button>
        <Button ref={saveRef} loading={saving} onClick={() => void save()}>Save result</Button>
      </div>
    </section>
  )
}
