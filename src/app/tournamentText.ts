/** Words for tournaments (M8), shared by the screens. */
import type { TournamentFormat, TournamentState, TTeam } from '../domain/tournament'

export const FORMAT_LABEL: Record<TournamentFormat, string> = {
  round_robin: 'Round robin',
  single_elim: 'Single elimination',
  pools: 'Pools → bracket',
  double_elim: 'Double elimination',
}

export function formatStart(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

export const settingsLine = (s: TournamentState) =>
  `${FORMAT_LABEL[s.format]} · ${s.matchFormat === 'doubles' ? 'Doubles' : 'Singles'} · to ${s.target} · ${s.courts} ${s.courts === 1 ? 'court' : 'courts'}`

export function teamLabel(team: TTeam | undefined, nameOf: (id: string) => string): string {
  return team ? team.players.map(nameOf).join(' & ') : 'TBD'
}

export function roundName(round: number, rounds: number): string {
  const left = rounds - round
  return left === 1 ? 'Final' : left === 2 ? 'Semifinals' : left === 3 ? 'Quarterfinals' : `Round ${round + 1}`
}
