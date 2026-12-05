/**
 * What the score announcer says after a change on the scoring screen (M5).
 * Standard court calls: "4, 2, 1." in doubles, "4, 2." in singles, with
 * "Side out." when the serve passes over, "Game point." when the next point
 * wins, and the winners by name at the end. After an undo or a corrected
 * score ("fix") it starts with "Correction."
 */
import { other, type ScoreState } from './scoring'

const spoken = (call: string) => `${call.split('-').join(', ')}.`

export function announcement(
  prev: ScoreState,
  next: ScoreState,
  kind: 'rally' | 'fix',
  nameOf: (playerId: string) => string,
): string | null {
  if (prev.scoreCall === next.scoreCall && prev.servingTeam === next.servingTeam && prev.winner === next.winner) return null

  if (next.winner) {
    const team = next.teams[next.winner]
    const who = team.map(nameOf).join(' and ')
    return `Game. ${who} ${team.length > 1 ? 'win' : 'wins'}, ${next.score[next.winner]} to ${next.score[other(next.winner)]}.`
  }

  const parts: string[] = []
  if (kind === 'fix') parts.push('Correction.')
  else if (prev.servingTeam !== next.servingTeam) parts.push('Side out.')
  parts.push(spoken(next.scoreCall))
  if (next.gamePoint) parts.push('Game point.')
  return parts.join(' ')
}
