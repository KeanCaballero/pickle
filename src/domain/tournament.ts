/**
 * Tournament mode (M8): round robin, single elimination, and pools → bracket.
 * Double elimination (M14): a winners bracket, a losers bracket and a grand final.
 *
 * Pure. The stored state holds only the settings, the teams (in seed order),
 * the pools, which games were called to which court, results the organizer
 * set, and withdrawals. Every game, standing and bracket slot is worked out
 * from that plus the finished matches, so nothing can drift out of step.
 * Design: docs/superpowers/specs/2026-12-05-m8-tournaments-design.md
 */
import type { MatchFormat } from './types'

export type TournamentFormat = 'round_robin' | 'single_elim' | 'pools' | 'double_elim'
export const MIN_TEAMS = 4
export const MAX_TEAMS = 32

export interface TTeam {
  id: string
  players: string[]
}

/** A game called to a court: the match it created and its two teams then. */
export interface CalledGame {
  matchId: string
  court: number
  a: string
  b: string
}

export interface TournamentState {
  name: string
  /** ISO time the tournament starts. */
  startsAt: string
  format: TournamentFormat
  matchFormat: MatchFormat
  target: 11 | 15
  courts: number
  /** Pools → bracket: how many from each pool advance. */
  advance: 1 | 2 | 3
  thirdPlace: boolean
  phase: 'signup' | 'live' | 'done'
  /** Seed order (first = top seed). */
  teams: TTeam[]
  /** Doubles: signed up without a partner, waiting for Auto-pair. */
  solo: string[]
  /** Team ids per pool (one pool for round robin), set at the start. */
  pools: string[][]
  called: Record<string, CalledGame>
  /** Results the organizer set, by fixture: points for side a and side b. */
  results: Record<string, { a: number; b: number }>
  withdrawn: string[]
  /** Random per tournament; decides coin flips, the same way every time. */
  seed: string
  /** The organizer reordered the seeds by hand (otherwise: by PickleRank at the start). */
  manualSeeds?: boolean
}

export interface Fixture {
  id: string
  stage: 'pool' | 'bracket' | 'third' | 'losers' | 'final'
  pool: number | null
  round: number
  /** null = not known yet (waiting on an earlier game) or a bye. */
  a: string | null
  b: string | null
}

/** Finished matches by match id: points for the match's team A and B. */
export type Finished = Map<string, { A: number; B: number }>

export interface StandingRow {
  team: string
  played: number
  wins: number
  losses: number
  pointsFor: number
  pointsAgainst: number
  /** Placed by the coin flip (everything else was equal). */
  coin: boolean
}

export const teamId = (players: readonly string[]) => [...players].sort().join('+')

export function newTournament(o: {
  name: string; startsAt: string; format: TournamentFormat; matchFormat: MatchFormat; target: 11 | 15; courts: number
  advance?: 1 | 2 | 3; thirdPlace?: boolean
}): TournamentState {
  return {
    ...o,
    advance: o.advance ?? 2,
    thirdPlace: o.thirdPlace ?? false,
    phase: 'signup',
    teams: [],
    solo: [],
    pools: [],
    called: {},
    results: {},
    withdrawn: [],
    seed: crypto.randomUUID(),
  }
}

// --- setup -----------------------------------------------------------------------

export const suggestedPools = (teams: number) => Math.max(2, Math.ceil(teams / 5))

/** Starts it: pools in snake order of the seeds (round robin: one pool). */
export function startTournament(s: TournamentState, o: { poolCount?: number } = {}): TournamentState {
  const n = s.teams.length
  if (n < MIN_TEAMS) throw new Error('NEED_4_TEAMS')
  if (n > MAX_TEAMS) throw new Error('TOO_MANY_TEAMS')
  let pools: string[][] = []
  if (s.format === 'round_robin') pools = [s.teams.map((t) => t.id)]
  if (s.format === 'pools') {
    const count = Math.min(Math.max(2, o.poolCount ?? suggestedPools(n)), Math.floor(n / 2))
    pools = Array.from({ length: count }, () => [])
    s.teams.forEach((t, i) => {
      const lap = Math.floor(i / count)
      const k = i % count
      pools[lap % 2 === 0 ? k : count - 1 - k]!.push(t.id)
    })
  }
  return { ...s, phase: 'live', pools, solo: [] }
}

/** Pairs solo sign-ups: balanced = strongest with weakest; random = shuffled. */
export function autoPair(s: TournamentState, mode: 'random' | 'balanced', rating: (p: string) => number, rng: () => number): TournamentState {
  let pool = [...s.solo]
  if (mode === 'balanced') pool.sort((x, y) => rating(y) - rating(x))
  else {
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      ;[pool[i], pool[j]] = [pool[j]!, pool[i]!]
    }
  }
  const teams: TTeam[] = []
  while (pool.length >= 2) {
    const pair = mode === 'balanced' ? [pool[0]!, pool[pool.length - 1]!] : [pool[0]!, pool[1]!]
    pool = mode === 'balanced' ? pool.slice(1, -1) : pool.slice(2)
    teams.push({ id: teamId(pair), players: pair })
  }
  return { ...s, teams: [...s.teams, ...teams], solo: pool }
}

const teamRating = (t: TTeam, rating: (p: string) => number) => t.players.reduce((sum, p) => sum + rating(p), 0) / t.players.length

export function seedByRating(s: TournamentState, rating: (p: string) => number): TournamentState {
  return { ...s, manualSeeds: false, teams: [...s.teams].sort((x, y) => teamRating(y, rating) - teamRating(x, rating)) }
}

/** Moves the team at `index` up (-1) or down (+1) one seed. */
export function moveTeam(s: TournamentState, index: number, dir: -1 | 1): TournamentState {
  const j = index + dir
  if (j < 0 || j >= s.teams.length) return s
  const teams = [...s.teams]
  ;[teams[index], teams[j]] = [teams[j]!, teams[index]!]
  return { ...s, teams, manualSeeds: true }
}

export function withdraw(s: TournamentState, team: string): TournamentState {
  return s.withdrawn.includes(team) ? s : { ...s, withdrawn: [...s.withdrawn, team] }
}

export function callGame(s: TournamentState, fixtureId: string, matchId: string, court: number, a: string, b: string): TournamentState {
  return { ...s, called: { ...s.called, [fixtureId]: { matchId, court, a, b } } }
}

// --- results ---------------------------------------------------------------------

/** Points for side a and b, or null if the game isn't decided. Forfeits score target–0. */
function scoreOf(s: TournamentState, f: Fixture, done: Finished): { a: number; b: number } | null {
  if (!f.a || !f.b) return null
  const set = s.results[f.id]
  if (set) return set
  const c = s.called[f.id]
  if (c && c.a === f.a && c.b === f.b) {
    const m = done.get(c.matchId)
    if (m) return { a: m.A, b: m.B }
  }
  const outA = s.withdrawn.includes(f.a)
  const outB = s.withdrawn.includes(f.b)
  if (outA && !outB) return { a: 0, b: s.target }
  if (outB && !outA) return { a: s.target, b: 0 }
  if (outA && outB) return { a: 0, b: 0 }
  return null
}

function winnerOf(s: TournamentState, f: Fixture, done: Finished): string | null {
  // a bye: the team that's there goes through
  if (f.stage === 'bracket' && f.round === 0 && (f.a === null) !== (f.b === null)) return f.a ?? f.b
  const r = scoreOf(s, f, done)
  if (!r || r.a === r.b) return null
  return r.a > r.b ? f.a : f.b
}
const loserOf = (s: TournamentState, f: Fixture, done: Finished) => {
  const w = winnerOf(s, f, done)
  return w && f.a && f.b ? (w === f.a ? f.b : f.a) : null
}

// --- round robin -----------------------------------------------------------------

/** Circle method: every team plays every other once, one game per team per round. */
function roundRobin(teams: readonly string[], pool: number): Fixture[] {
  const list: (string | null)[] = [...teams]
  if (list.length % 2) list.push(null)
  const n = list.length
  const out: Fixture[] = []
  for (let r = 0; r < n - 1; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = list[i]!
      const b = list[n - 1 - i]!
      if (a && b) out.push({ id: `p${pool}-${r}-${i}`, stage: 'pool', pool, round: r, a, b })
    }
    list.splice(1, 0, list.pop()!) // keep the first, rotate the rest
  }
  return out
}

/** A number in [0, 1) from the tournament's seed and a team: the coin. */
function coin(seed: string, team: string): number {
  let h = 2166136261
  for (const ch of `${seed}:${team}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return (h >>> 0) / 2 ** 32
}

function table(s: TournamentState, teams: readonly string[], games: readonly Fixture[], done: Finished): StandingRow[] {
  const rows = new Map(teams.map((t) => [t, { team: t, played: 0, wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0, coin: false }]))
  const decided: { a: string; b: string; sa: number; sb: number }[] = []
  for (const f of games) {
    const r = scoreOf(s, f, done)
    if (!r || !f.a || !f.b || r.a === r.b) continue
    decided.push({ a: f.a, b: f.b, sa: r.a, sb: r.b })
    const A = rows.get(f.a)!
    const B = rows.get(f.b)!
    A.played++; B.played++
    A.pointsFor += r.a; A.pointsAgainst += r.b
    B.pointsFor += r.b; B.pointsAgainst += r.a
    if (r.a > r.b) { A.wins++; B.losses++ } else { B.wins++; A.losses++ }
  }
  const diff = (x: StandingRow) => x.pointsFor - x.pointsAgainst
  const seedIndex = (team: string) => s.teams.findIndex((x) => x.id === team)
  const byWins = new Map<number, StandingRow[]>()
  for (const row of rows.values()) byWins.set(row.wins, [...(byWins.get(row.wins) ?? []), row])
  const out: StandingRow[] = []
  for (const wins of [...byWins.keys()].sort((x, y) => y - x)) {
    const tied = byWins.get(wins)!
    const inTie = new Set(tied.map((t) => t.team))
    const h2h = new Map(tied.map((t) => [t.team, 0]))
    for (const g of decided) {
      if (inTie.has(g.a) && inTie.has(g.b)) {
        const w = g.sa > g.sb ? g.a : g.b
        h2h.set(w, h2h.get(w)! + 1)
      }
    }
    const key = (x: StandingRow) => [h2h.get(x.team)!, diff(x), x.pointsFor]
    tied.sort((x, y) => {
      const [kx, ky] = [key(x), key(y)]
      for (let i = 0; i < kx.length; i++) if (kx[i] !== ky[i]) return ky[i]! - kx[i]!
      // Nothing played yet: seed order. Otherwise everything is equal: the coin.
      if (!x.played || !y.played) return x.played - y.played || seedIndex(x.team) - seedIndex(y.team)
      return coin(s.seed, y.team) - coin(s.seed, x.team)
    })
    tied.forEach((row, i) => {
      const same = (o?: StandingRow) => !!o && !!o.played && !!row.played && key(o).every((v, j) => v === key(row)[j])
      row.coin = same(tied[i - 1]) || same(tied[i + 1])
    })
    out.push(...tied)
  }
  return out
}

/** Standings per pool (round robin: one table), best first. */
export function standings(s: TournamentState, done: Finished): StandingRow[][] {
  const pool = poolFixtures(s)
  return s.pools.map((teams, i) => table(s, teams, pool.filter((f) => f.pool === i), done))
}

const poolFixtures = (s: TournamentState) => s.pools.flatMap((teams, i) => roundRobin(teams, i))
const poolsDone = (s: TournamentState, done: Finished) => poolFixtures(s).every((f) => scoreOf(s, f, done))

// --- bracket ---------------------------------------------------------------------

/** Standard seeding order for a bracket of `size`: 1 v size, and so on. */
function seedOrder(size: number): number[] {
  let order = [1]
  while (order.length < size) {
    const n = order.length * 2
    order = order.flatMap((x) => [x, n + 1 - x])
  }
  return order
}

/**
 * Who goes into the bracket, in seed order. Single elimination: the teams.
 * Pools: pool winners first (in pool order), then runners-up, and so on, with
 * first-round games between teams of the same pool swapped apart where possible.
 * Empty until every pool game is done.
 */
export function bracketSeeds(s: TournamentState, done: Finished): string[] {
  if (s.format === 'single_elim' || s.format === 'double_elim') return s.teams.map((t) => t.id)
  if (s.format !== 'pools' || !poolsDone(s, done)) return []
  const tables = standings(s, done)
  const poolOf = new Map<string, number>()
  tables.forEach((t, i) => t.forEach((r) => poolOf.set(r.team, i)))
  const seeds: string[] = []
  for (let k = 0; k < s.advance; k++) for (const t of tables) if (t[k]) seeds.push(t[k]!.team)
  const order = seedOrder(nextPow2(seeds.length))
  const opponent = (seedIdx: number) => {
    const pos = order.indexOf(seedIdx + 1)
    const other = order[pos % 2 === 0 ? pos + 1 : pos - 1]! - 1
    return other < seeds.length ? other : -1
  }
  // walk from the lowest seed up; swap a clashing team with the next seed of another pool
  for (let i = seeds.length - 1; i >= 0; i--) {
    const o = opponent(i)
    if (o < 0 || poolOf.get(seeds[i]!) !== poolOf.get(seeds[o]!)) continue
    for (let j = i - 1; j >= 0; j--) {
      if (j === o) continue
      const swapped = [...seeds]
      ;[swapped[i], swapped[j]] = [swapped[j]!, swapped[i]!]
      const clash = (x: number) => { const y = opponent(x); return y >= 0 && poolOf.get(swapped[x]!) === poolOf.get(swapped[y]!) }
      if (!clash(i) && !clash(j)) { seeds.splice(0, seeds.length, ...swapped); break }
    }
  }
  return seeds
}

const nextPow2 = (n: number) => 2 ** Math.ceil(Math.log2(Math.max(2, n)))

function bracketFixtures(s: TournamentState, done: Finished): Fixture[] {
  if (s.format === 'round_robin') return []
  if (s.format === 'double_elim') return doubleFixtures(s, done)
  let entrants = bracketSeeds(s, done)
  const pending = entrants.length === 0
  if (pending) entrants = Array.from({ length: s.format === 'pools' ? s.advance * s.pools.length : s.teams.length }, () => '')
  const size = nextPow2(entrants.length)
  const order = seedOrder(size)
  const rounds = Math.log2(size)
  const out: Fixture[] = []
  let prev: Fixture[] = []
  for (let r = 0; r < rounds; r++) {
    const cur: Fixture[] = []
    for (let i = 0; i < size / 2 ** (r + 1); i++) {
      let a: string | null
      let b: string | null
      if (r === 0) {
        a = entrants[order[2 * i]! - 1] || null
        b = entrants[order[2 * i + 1]! - 1] || null
      } else {
        a = winnerOf(s, prev[2 * i]!, done)
        b = winnerOf(s, prev[2 * i + 1]!, done)
      }
      cur.push({ id: `b${r}-${i}`, stage: 'bracket', pool: null, round: r, a, b })
    }
    out.push(...cur)
    prev = cur
  }
  if (s.thirdPlace && rounds >= 2) {
    const semis = out.filter((f) => f.round === rounds - 2)
    out.push({ id: 'third', stage: 'third', pool: null, round: rounds - 1, a: loserOf(s, semis[0]!, done), b: loserOf(s, semis[1]!, done) })
  }
  // byes aren't games: drop first-round fixtures with one side empty
  return out.filter((f) => !(f.round === 0 && f.stage === 'bracket' && (f.a === null) !== (f.b === null) && !pending))
}

// --- double elimination -----------------------------------------------------------

/** Internal only: an empty slot that always loses. Never in a returned fixture. */
const BYE = '~bye'

/**
 * Winners bracket (b{round}-{i}), losers bracket (l{round}-{i}) and the grand
 * final (gf). Losers-bracket round 0 pairs the first-round losers; then each
 * odd round takes the losers dropping from the next winners round (in reverse
 * order, so early rematches are rarer), each even round pairs the survivors.
 * If the losers-bracket team wins the grand final, both have one loss: gf2.
 * Byes and games against a bye go straight through and aren't listed.
 */
function doubleFixtures(s: TournamentState, done: Finished): Fixture[] {
  const entrants = s.teams.map((t) => t.id)
  const size = nextPow2(entrants.length)
  const order = seedOrder(size)
  const k = Math.log2(size)
  const out: Fixture[] = []
  const res = (f: Fixture): { w: string; l: string } | null => {
    if (f.a === null || f.b === null) return null
    if (f.a === BYE) return { w: f.b, l: BYE }
    if (f.b === BYE) return { w: f.a, l: BYE }
    const w = winnerOf(s, f, done)
    return w ? { w, l: w === f.a ? f.b : f.a } : null
  }
  const add = (f: Fixture) => (out.push(f), f)

  const W: Fixture[][] = []
  for (let r = 0; r < k; r++) {
    W.push(Array.from({ length: size / 2 ** (r + 1) }, (_, i) => add({
      id: `b${r}-${i}`, stage: 'bracket', pool: null, round: r,
      a: r === 0 ? entrants[order[2 * i]! - 1] ?? BYE : res(W[r - 1]![2 * i]!)?.w ?? null,
      b: r === 0 ? entrants[order[2 * i + 1]! - 1] ?? BYE : res(W[r - 1]![2 * i + 1]!)?.w ?? null,
    })))
  }

  let prev = Array.from({ length: size / 4 }, (_, i) => add({
    id: `l0-${i}`, stage: 'losers', pool: null, round: 0,
    a: res(W[0]![2 * i]!)?.l ?? null, b: res(W[0]![2 * i + 1]!)?.l ?? null,
  }))
  for (let j = 1; j < k; j++) {
    const drop = W[j]!
    const n = prev.length
    const p = prev
    prev = Array.from({ length: n }, (_, i) => add({
      id: `l${2 * j - 1}-${i}`, stage: 'losers', pool: null, round: 2 * j - 1,
      a: res(p[i]!)?.w ?? null, b: res(drop[n - 1 - i]!)?.l ?? null,
    }))
    if (j < k - 1) {
      const q = prev
      prev = Array.from({ length: n / 2 }, (_, i) => add({
        id: `l${2 * j}-${i}`, stage: 'losers', pool: null, round: 2 * j,
        a: res(q[2 * i]!)?.w ?? null, b: res(q[2 * i + 1]!)?.w ?? null,
      }))
    }
  }

  const gf = add({ id: 'gf', stage: 'final', pool: null, round: 0, a: res(W[k - 1]![0]!)?.w ?? null, b: res(prev[0]!)?.w ?? null })
  const first = res(gf)
  if (first && first.w === gf.b) add({ id: 'gf2', stage: 'final', pool: null, round: 1, a: gf.a, b: gf.b })
  return out.filter((f) => f.a !== BYE && f.b !== BYE)
}

/** Double elimination: the grand final's winner (game 2 if there was one). */
function doubleChampion(s: TournamentState, done: Finished): string | null {
  const finals = doubleFixtures(s, done).filter((f) => f.stage === 'final')
  return finals.length ? winnerOf(s, finals.at(-1)!, done) : null
}

// --- everything together ---------------------------------------------------------

/** Every game: pool games (in round order), then the bracket. */
export function fixtures(s: TournamentState, done: Finished): Fixture[] {
  if (s.phase === 'signup') return []
  return [...poolFixtures(s).sort((x, y) => x.round - y.round || x.pool! - y.pool!), ...bracketFixtures(s, done)]
}

export const isDecided = (s: TournamentState, f: Fixture, done: Finished) => !!scoreOf(s, f, done)
export const fixtureScore = scoreOf
export const fixtureWinner = winnerOf

/**
 * Games that can be called now, best first: both teams known, not decided,
 * not called yet, neither team on court (`busy`), lowest round first, and the
 * bracket only once every pool game is done.
 */
export function nextToCall(s: TournamentState, done: Finished, busy: ReadonlySet<string>): Fixture[] {
  const all = fixtures(s, done)
  const poolLeft = all.some((f) => f.stage === 'pool' && !isDecided(s, f, done))
  const played = new Map<string, number>()
  for (const f of all) if (isDecided(s, f, done)) for (const t of [f.a!, f.b!]) played.set(t, (played.get(t) ?? 0) + 1)
  return all
    .map((f, order) => ({ f, order }))
    .filter(({ f }) =>
      f.a && f.b && !isDecided(s, f, done) && !s.called[f.id] && !busy.has(f.a) && !busy.has(f.b) &&
      !(poolLeft && f.stage !== 'pool'))
    .sort((x, y) => x.f.round - y.f.round ||
      ((played.get(x.f.a!) ?? 0) + (played.get(x.f.b!) ?? 0)) - ((played.get(y.f.a!) ?? 0) + (played.get(y.f.b!) ?? 0)) ||
      x.order - y.order)
    .map(({ f }) => f)
}

/** The winning team, once the tournament is decided. */
export function champion(s: TournamentState, done: Finished): string | null {
  if (s.phase === 'signup') return null
  if (s.format === 'round_robin') {
    const all = poolFixtures(s)
    return all.every((f) => isDecided(s, f, done)) ? (standings(s, done)[0]![0]?.team ?? null) : null
  }
  if (s.format === 'double_elim') return doubleChampion(s, done)
  const final = bracketFixtures(s, done).filter((f) => f.stage === 'bracket').at(-1)
  return final ? winnerOf(s, final, done) : null
}

/** Every game decided (including a 3rd place match): the tournament is over. */
export function allDecided(s: TournamentState, done: Finished): boolean {
  if (s.phase === 'signup' || !champion(s, done)) return false
  return fixtures(s, done).every((f) => !f.a || !f.b || isDecided(s, f, done))
}

/**
 * The organizer sets a game's result. Later bracket games whose teams change
 * because of it lose their court call and result (`cleared`, so the app can
 * warn first).
 */
export function setResult(s: TournamentState, fixtureId: string, score: { a: number; b: number }, done: Finished): { state: TournamentState; cleared: string[] } {
  let next: TournamentState = { ...s, results: { ...s.results, [fixtureId]: score } }
  const cleared: string[] = []
  for (;;) {
    const byId = new Map(fixtures(next, done).map((f) => [f.id, f]))
    const stale = [...new Set([...Object.keys(next.called), ...Object.keys(next.results)])].filter((id) => {
      if (id === fixtureId) return false
      const f = byId.get(id)
      const c = next.called[id]
      return !f || (c && (c.a !== f.a || c.b !== f.b))
    })
    if (!stale.length) break
    const called = { ...next.called }
    const results = { ...next.results }
    for (const id of stale) { delete called[id]; delete results[id]; cleared.push(id) }
    next = { ...next, called, results }
  }
  return { state: next, cleared: [...new Set(cleared)] }
}
