import type { Page } from '@playwright/test'
import { GROUP, PAIRINGS, PLAYERS, SCORES } from './fixtures'

/** Fixed clock + the audit's data in the demo app's IndexedDB. Returns the group id. */
export async function seedDemo(page: Page): Promise<string> {
  await page.clock.setFixedTime(new Date('2026-12-14T09:00:00+08:00'))
  await page.goto('/profiles')
  return page.evaluate(
    async ({ players, group, pairings, scores }) => {
      // Served by the Vite dev server; paths in variables so TypeScript leaves them alone.
      const repoUrl = '/src/db/repo.ts'
      const schemaUrl = '/src/db/schema.ts'
      const repo = await import(/* @vite-ignore */ repoUrl)
      const { db } = await import(/* @vite-ignore */ schemaUrl)
      const id: Record<string, string> = {}
      for (const [k, [n, a]] of players.entries()) {
        id[n] = (await repo.createLocalPlayer(db, { display_name: n, avatar: a, pin: '123456' })).id
        // Distinct sign-up times: demo mode makes the first profile the admin (Kean).
        await db.players.update(id[n]!, { created_at: new Date(Date.UTC(2026, 11, 1, 0, k)).toISOString() })
      }
      const g = await repo.createLocalGroup(db, { name: group, created_by: id.Kean })
      for (const [n] of players.slice(1)) await repo.joinLocalGroup(db, g.id, id[n]!)
      for (let r = 0; r < 2; r++)
        for (let i = 0; i < pairings.length; i++) {
          const [A, B] = pairings[i]!
          const m = await repo.startMatch(db, {
            group_id: g.id, scorer_id: id.Kean, format: 'doubles', target_points: 11, win_by: 2,
            teams: { A: A.map((x: string) => id[x]), B: B.map((x: string) => id[x]) },
          })
          const s = scores[(i + r) % scores.length]!
          await repo.enterFinalScore(db, m.id, id.Kean, { A: s[0], B: s[1] })
          // Distinct times (the clock is frozen), so game order and ratings never vary.
          const at = new Date(Date.UTC(2026, 11, 13, 1, (r * pairings.length + i) * 10)).toISOString()
          await db.matches.update(m.id, { created_at: at, started_at: at, finished_at: at })
        }
      localStorage.setItem('pickle.session.player_id', id.Kean!)
      return g.id as string
    },
    { players: PLAYERS, group: GROUP, pairings: PAIRINGS, scores: SCORES },
  )
}

/** A live doubles game for the score screen: Kean & Ana v Mark & Sam, 7–5, Kean's side serving. */
export async function seedLiveMatch(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const repoUrl = '/src/db/repo.ts'
    const schemaUrl = '/src/db/schema.ts'
    const repo = await import(/* @vite-ignore */ repoUrl)
    const { db } = await import(/* @vite-ignore */ schemaUrl)
    const players = await db.players.toArray()
    const id = (n: string) => players.find((p: { display_name: string }) => p.display_name === n)!.id as string
    const g = (await db.groups.toArray())[0]!
    const m = await repo.startMatch(db, {
      group_id: g.id, scorer_id: id('Kean'), format: 'doubles', target_points: 11, win_by: 2,
      teams: { A: [id('Kean'), id('Ana')], B: [id('Mark'), id('Sam')] },
    })
    await repo.appendEvent(db, m.id, id('Kean'), {
      type: 'SCORE_CORRECTED',
      data: { score: { A: 7, B: 5 }, serving_team: 'A', server_number: 1, server_id: id('Kean') },
    })
    return m.id as string
  })
}

/** A finished 6-player singles tournament (2 pools, then a bracket), played out in full. Returns its id. */
export async function seedTournament(page: Page, groupId: string): Promise<string> {
  return page.evaluate(async (gid) => {
    const storeUrl = '/src/app/tournamentStore.ts'
    const domainUrl = '/src/domain/tournament.ts'
    const schemaUrl = '/src/db/schema.ts'
    const { demoTournaments } = await import(/* @vite-ignore */ storeUrl)
    const t = await import(/* @vite-ignore */ domainUrl)
    const { db } = await import(/* @vite-ignore */ schemaUrl)
    const players = ((await db.players.toArray()) as { id: string; created_at: string }[]).sort((a, b) => a.created_at.localeCompare(b.created_at))
    let s = t.startTournament({
      ...t.newTournament({ name: 'Winter Cup', startsAt: '2026-12-13T01:00:00.000Z', format: 'pools', matchFormat: 'singles', target: 11, courts: 2, advance: 2, thirdPlace: true }),
      teams: players.map((p) => ({ id: p.id, players: [p.id] })),
    }, { poolCount: 2 })
    const done = new Map()
    // The listed side (A) always wins, by a margin that varies with the game, so tables are stable.
    for (let k = 0; k < 40 && !t.allDecided(s, done); k++) {
      const open = t.fixtures(s, done).filter((f: { a: string | null; b: string | null }) => f.a && f.b && !t.isDecided(s, f, done))
      for (const [i, f] of open.entries()) s = t.setResult(s, f.id, { a: 11, b: (k + i) % 9 }, done).state
    }
    const r = await demoTournaments.create(gid, s)
    const all = JSON.parse(localStorage.getItem('pickle.tournaments')!)
    const winner = s.teams.find((x: { id: string }) => x.id === t.champion(s, done))
    all[r.id] = { ...all[r.id], status: 'done', championPlayers: winner ? winner.players : [] }
    localStorage.setItem('pickle.tournaments', JSON.stringify(all))
    return r.id as string
  }, groupId)
}

/**
 * A game for the game screen: Sunday 7 pm at Rizal courts, room for 4, five going
 * (so one is on the waitlist) and one maybe. Written straight to the demo store
 * with fixed answer times, because the frozen clock would tie them. Returns its id.
 */
export async function seedGame(page: Page, groupId: string): Promise<string> {
  return page.evaluate(async (gid) => {
    const schemaUrl = '/src/db/schema.ts'
    const { db } = await import(/* @vite-ignore */ schemaUrl)
    const players = (await db.players.toArray()) as { id: string; display_name: string }[]
    const id = (n: string) => players.find((p) => p.display_name === n)!.id
    const game = {
      id: 'game-sunday', groupId: gid, hostId: id('Kean'), startsAt: '2026-12-20T11:00:00.000Z', tz: 'Asia/Manila',
      place: 'Rizal courts', note: 'Bring a light ball, the court is fast.', cap: 4, status: 'upcoming',
    }
    const going = ['Kean', 'Mariel', 'Mark', 'Jay', 'Sam']
    const rsvps = [
      ...going.map((n, i) => ({ playerId: id(n), answer: 'going', goingSince: new Date(Date.UTC(2026, 11, 14, 1, i)).toISOString() })),
      { playerId: id('Ana'), answer: 'maybe', goingSince: null },
    ]
    localStorage.setItem('pickle.games', JSON.stringify({ games: { [game.id]: game }, rsvps: { [game.id]: rsvps } }))
    return game.id
  }, groupId)
}
