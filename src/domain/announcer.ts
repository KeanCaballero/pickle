/**
 * Courtside announcer script engine (M5 + M26 AAA upgrade).
 * Supports three voice personalities:
 * - 'referee': crisp official tournament calls (default, 100% M5 compatible)
 * - 'hype': arena energy for Deuce, Golden Pickle shutouts, 4+ point runs, comebacks, finals & champions
 * - 'chill': relaxed, friendly social-court calls
 */
import { other, type ScoreState } from './scoring'

export type AnnouncerStyle = 'referee' | 'hype' | 'chill'

export interface AnnouncementOptions {
  style?: AnnouncerStyle
  /** Consecutive points scored by the current serving team. */
  run?: number
  /** True when the winning team trailed by 4+ points earlier in the game. */
  comeback?: boolean
}

export type CourtSfxKind = 'point' | 'sideout' | 'gamepoint' | 'whistle' | 'fanfare' | 'roulette'

const spoken = (call: string) => `${call.split('-').join(', ')}.`

function joinNames(names: readonly string[]): string {
  if (names.length === 0) return 'Player'
  if (names.length === 1) return names[0]!
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

export function announcement(
  prev: ScoreState,
  next: ScoreState,
  kind: 'rally' | 'fix',
  nameOf: (playerId: string) => string,
  opts?: AnnouncementOptions,
): string | null {
  if (prev.scoreCall === next.scoreCall && prev.servingTeam === next.servingTeam && prev.winner === next.winner) return null

  const style: AnnouncerStyle = opts?.style ?? 'referee'

  if (next.winner) {
    const team = next.teams[next.winner]
    const who = joinNames(team.map(nameOf))
    const winScore = next.score[next.winner]
    const loseScore = next.score[other(next.winner)]
    const verb = team.length > 1 ? 'win' : 'wins'

    if (style === 'hype') {
      if (loseScore === 0) {
        return `Golden Pickle! Shutout! ${who} ${verb}, ${winScore} to 0!`
      }
      if (opts?.comeback) {
        return `What a comeback! ${who} ${verb}, ${winScore} to ${loseScore}!`
      }
      return `Game! ${who} take it, ${winScore} to ${loseScore}!`
    }

    if (style === 'chill') {
      return `Nice game! ${who} ${verb}, ${winScore} to ${loseScore}.`
    }

    return `Game. ${who} ${verb}, ${winScore} to ${loseScore}.`
  }

  const parts: string[] = []
  const sideOut = prev.servingTeam !== next.servingTeam
  if (kind === 'fix') parts.push('Correction.')
  else if (sideOut) parts.push(style === 'hype' ? 'Side out!' : 'Side out.')

  parts.push(spoken(next.scoreCall))

  const deuce = next.winBy >= 2 && next.score.A >= next.targetPoints - 1 && next.score.A === next.score.B
  if (style === 'hype') {
    if (deuce) {
      parts.push('Deuce! Win by two!')
    } else if (next.gamePoint) {
      parts.push('Game point! Lock in!')
    } else if (!sideOut && kind === 'rally' && (opts?.run ?? 0) >= 4) {
      parts.push(`${opts!.run} straight! Heating up!`)
    }
  } else if (style === 'chill') {
    if (deuce) parts.push('All tied up, win by two.')
    else if (next.gamePoint) parts.push('Game point.')
  } else {
    if (next.gamePoint) parts.push('Game point.')
  }

  return parts.join(' ')
}

export function sfxForAnnouncement(prev: ScoreState, next: ScoreState, kind: 'rally' | 'fix'): CourtSfxKind | null {
  if (prev.scoreCall === next.scoreCall && prev.servingTeam === next.servingTeam && prev.winner === next.winner) return null
  if (next.winner) return 'fanfare'
  if (kind === 'fix') return 'whistle'
  if (next.gamePoint) return 'gamepoint'
  if (prev.servingTeam !== next.servingTeam) return 'sideout'
  return 'point'
}

export interface RouletteCourtAnnouncement {
  court: number
  teamA: string[]
  teamB: string[]
}

export function announceRouletteRound(courts: readonly RouletteCourtAnnouncement[], style: AnnouncerStyle = 'referee'): string {
  if (courts.length === 0) return ''
  const lines = courts.map(
    (c) => `Court ${c.court}: ${joinNames(c.teamA)} versus ${joinNames(c.teamB)}.`,
  )
  if (style === 'hype') return `Courts are live! ${lines.join(' ')} Let's play!`
  if (style === 'chill') return `Next up! ${lines.join(' ')}`
  return lines.join(' ')
}

export function announceTournamentMatch(
  roundLabel: string,
  teamA: readonly string[],
  teamB: readonly string[],
  style: AnnouncerStyle = 'referee',
  court?: number,
): string {
  const where = court ? ` on Court ${court}` : ''
  const matchup = `${joinNames(teamA)} versus ${joinNames(teamB)}`
  if (style === 'hype') return `${roundLabel}${where}! ${matchup}. Let's go!`
  if (style === 'chill') return `${roundLabel}${where}: ${matchup}.`
  return `${roundLabel}${where}. ${matchup}.`
}

export function announceTournamentChampion(
  championNames: readonly string[],
  tournamentName: string,
  style: AnnouncerStyle = 'referee',
): string {
  const who = joinNames(championNames)
  const title = championNames.length > 1 ? 'champions' : 'champion'
  if (style === 'hype') return `And your ${tournamentName} ${title}: ${who}!`
  if (style === 'chill') return `Congrats to ${who}, your ${tournamentName} ${title}.`
  return `Tournament complete. ${who}, ${tournamentName} ${title}.`
}
