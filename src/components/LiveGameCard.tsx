import { Eye, Play } from 'lucide-react'
import { teamName } from '../app/hooks'
import type { MatchPlayerRow, MatchRow, PlayerRow } from '../db/schema'
import { Button, Card, Chip } from '../ui'

/** A live or paused game: who's playing, the score, and Resume scoring (the scorer) or Watch. */
export function LiveGameCard({ match, roster, players, me }: { match: MatchRow; roster: MatchPlayerRow[]; players: Map<string, PlayerRow>; me: string | null | undefined }) {
  const ids = (t: 'A' | 'B') => roster.filter((r) => r.team === t).sort((a, b) => a.position - b.position).map((r) => r.player_id)
  const scoring = match.scorer_id === me
  return (
    <Card as="article" className="pk-card-hover p-4" aria-label={`Live game: ${teamName(ids('A'), players)} vs ${teamName(ids('B'), players)}`}>
      <div className="flex items-center justify-between gap-2">
        <Chip tone={match.status === 'paused' ? 'neutral' : 'live'}>{match.status === 'paused' ? 'Paused' : 'Live'}</Chip>
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1">
        <p className="truncate font-semibold">{teamName(ids('A'), players)}</p>
        <p key={`${match.score_a}-${match.score_b}`} className="numeric row-span-2 animate-[pop_240ms_var(--ease-snap)] text-[2.25rem] leading-none font-semibold">{match.score_a}–{match.score_b}</p>
        <p className="truncate font-semibold text-muted">{teamName(ids('B'), players)}</p>
      </div>
      <Button className="mt-4 w-full" variant={scoring ? 'primary' : 'quiet'} icon={scoring ? Play : Eye}
        to={scoring ? `/matches/${match.id}/score` : `/matches/${match.id}`}>
        {scoring ? 'Resume scoring' : 'Watch'}
      </Button>
    </Card>
  )
}
