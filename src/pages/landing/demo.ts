/**
 * Marketing demo content for the public landing page ONLY.
 * These names and numbers never touch the database or the app.
 *
 * Kept consistent with the real rules: Kean + Mariel play together against
 * Mark + Jay, and an even match moves each player K/2 = 16 points in PickleRank.
 */
export const DEMO = {
  liveMatch: { number: '#024', court: 1, teamA: ['Kean', 'Mariel'], teamB: ['Mark', 'Jay'], scoreA: 7, scoreB: 5, final: [11, 9] as const, server: 'Kean' },
  heroMatch: { number: '#026', court: 2, teamA: 'Kean + Mariel', teamB: 'Mark + Jay', scoreA: 6, scoreB: 4 },
  ranks: [
    { name: 'Kean', avatar: 'K', rating: 1128, w: 18, l: 7, form: 'WWLWW' },
    { name: 'Mariel', avatar: 'M', rating: 1084, w: 15, l: 9, form: 'WLWWL' },
    { name: 'Jay', avatar: 'J', rating: 1041, w: 12, l: 10, form: 'LWWLW' },
    { name: 'Mark', avatar: 'Mk', rating: 996, w: 9, l: 13, form: 'LLWLW' },
  ],
  delta: 16,
  /** Kean (top of the table) and the rating change shown after the match. */
  leaderRating: 1128,
  swing: [
    { name: 'Kean', avatar: 'K', rating: 1128, sign: 1 },
    { name: 'Jay', avatar: 'J', rating: 1041, sign: -1 },
  ],
  /** Who showed up today: the first four are ticked in. */
  squad: [
    { name: 'Kean', avatar: 'K' },
    { name: 'Mariel', avatar: 'M' },
    { name: 'Jay', avatar: 'J' },
    { name: 'Mark', avatar: 'Mk' },
    { name: 'Sam', avatar: 'S' },
    { name: 'Rio', avatar: 'R' },
  ],
  teams: { a: { names: 'Kean + Mariel', avg: 1106 }, b: { names: 'Mark + Jay', avg: 1019 } },
  rivalry: { a: 'Kean', b: 'Mark', matches: 12, winsA: 7, winsB: 5 },
  duo: { a: 'Kean', b: 'Mariel', w: 7, l: 2 },
  spectator: { number: '#027', court: 3, teamA: ['Jay', 'Sam'], teamB: ['Rio', 'Nina'], scoreA: 6, scoreB: 4, scorer: 'Jay' },
  tournament: { name: 'Sunday Open', format: 'Double elim · 8 teams', courtCall: 'Court 1 · Semifinal', score: '11-8' },
  announcerCall: '“Eight, five, one. Game point.”',
  vfx: ['Solar Embers', 'Plasma Arcs', 'Prism Nova'] as const,
  kudos: ['Clutch dink', 'Brick wall', 'Great partner'] as const,
}
