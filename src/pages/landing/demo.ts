/**
 * Marketing demo content for the public landing page ONLY.
 * These names and numbers never touch the database or the app.
 *
 * Kept consistent with the real rules: Balanced roulette pairs Kean + Mark against
 * Mariel + Jay (team averages 1062 vs 1063), and an even match moves each player
 * K/2 = 16 points in PickleRank.
 */
export const DEMO = {
  liveMatch: { number: '#024', court: 1, teamA: ['Kean', 'Mark'], teamB: ['Mariel', 'Jay'], scoreA: 7, scoreB: 5, final: [11, 9] as const, server: 'Kean' },
  heroMatch: { number: '#026', court: 2, teamA: 'Kean + Mark', teamB: 'Mariel + Jay', scoreA: 6, scoreB: 4 },
  ranks: [
    { name: 'Kean', avatar: '🦊', rating: 1128, w: 18, l: 7, form: 'WWLWW' },
    { name: 'Mariel', avatar: '🌊', rating: 1084, w: 15, l: 9, form: 'WLWWL' },
    { name: 'Jay', avatar: '⚡', rating: 1041, w: 12, l: 10, form: 'LWWLW' },
    { name: 'Mark', avatar: '🐻', rating: 996, w: 9, l: 13, form: 'LLWLW' },
  ],
  delta: 16,
  /** Kean (top of the table) and the rating change shown after the match. */
  leaderRating: 1128,
  swing: [
    { name: 'Kean', avatar: '🦊', rating: 1128, sign: 1 },
    { name: 'Jay', avatar: '⚡', rating: 1041, sign: -1 },
  ],
  /** Who showed up today: the first four are ticked in. */
  squad: [
    { name: 'Kean', avatar: '🦊' },
    { name: 'Mariel', avatar: '🌊' },
    { name: 'Jay', avatar: '⚡' },
    { name: 'Mark', avatar: '🐻' },
    { name: 'Sam', avatar: '🐸' },
    { name: 'Rio', avatar: '🦅' },
  ],
  teams: { a: { names: 'Kean + Mark', avg: 1062 }, b: { names: 'Mariel + Jay', avg: 1063 } },
  rivalry: { a: 'Kean', b: 'Mariel', matches: 12, winsA: 7, winsB: 5 },
  duo: { a: 'Kean', b: 'Jay', w: 7, l: 2 },
  spectator: { number: '#027', court: 3, teamA: ['Jay', 'Sam'], teamB: ['Rio', 'Nina'], scoreA: 6, scoreB: 4, scorer: 'Jay' },
}
