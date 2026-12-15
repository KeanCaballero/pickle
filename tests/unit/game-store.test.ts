import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { answerGame, failedAnswer, flushAnswers, pendingAnswer } from '../../src/app/games'
import { demoGames, type GameInput, type GameStore } from '../../src/app/gameStore'

const ME = 'p-kean'
const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString()
const input = (over: Partial<GameInput> = {}): GameInput => ({
  groupId: 'g1', startsAt: inDays(2), tz: 'Asia/Manila', place: 'Rizal courts', note: '', cap: null, ...over,
})
const setOnline = (v: boolean) => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => v })

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('pickle.session.player_id', ME)
  setOnline(true)
})
afterEach(() => setOnline(true))

describe('demo game store', () => {
  it('posts, loads and answers', async () => {
    const r = await demoGames.post(input({ note: 'Bring water', cap: 8 }))
    if (!r.ok) throw new Error(r.error)
    expect(await demoGames.answer(r.id, 'going')).toEqual({ ok: true })
    const got = await demoGames.load(r.id)
    if (!got || got === 'offline') throw new Error('not loaded')
    expect(got.game).toMatchObject({ groupId: 'g1', hostId: ME, place: 'Rizal courts', note: 'Bring water', cap: 8, status: 'upcoming' })
    expect(got.rsvps).toEqual([expect.objectContaining({ playerId: ME, answer: 'going' })])
  })

  it('list hides past games and sorts soonest first', async () => {
    const later = await demoGames.post(input({ startsAt: inDays(5), place: 'Later' }))
    const sooner = await demoGames.post(input({ startsAt: inDays(1), place: 'Sooner' }))
    if (!later.ok || !sooner.ok) throw new Error('post failed')
    // a game that started 7 hours ago is past
    const all = JSON.parse(localStorage.getItem('pickle.games')!)
    all.games[later.id].startsAt = new Date(Date.now() - 7 * 3_600_000).toISOString()
    localStorage.setItem('pickle.games', JSON.stringify(all))
    const list = await demoGames.list(['g1'])
    expect(list === 'offline' ? [] : list.map((g) => g.place)).toEqual(['Sooner'])
  })

  it('a cancelled game refuses answers', async () => {
    const r = await demoGames.post(input())
    if (!r.ok) throw new Error(r.error)
    await demoGames.cancel(r.id)
    expect(await demoGames.answer(r.id, 'going')).toEqual({ ok: false, error: 'This game is over or was cancelled.' })
  })
})

describe('what the activity feed needs (M12)', () => {
  it('a game knows when it was posted and last changed', async () => {
    const r = await demoGames.post(input())
    if (!r.ok) throw new Error(r.error)
    const [g] = await demoGames.list(['g1']) as Exclude<Awaited<ReturnType<GameStore['list']>>, 'offline'>
    expect(g!.createdAt).toBeTruthy()
    expect(g!.updatedAt).toBe(g!.createdAt)
    await new Promise((res) => setTimeout(res, 5))
    await demoGames.cancel(r.id)
    const [c] = await demoGames.list(['g1']) as Exclude<Awaited<ReturnType<GameStore['list']>>, 'offline'>
    expect(c!.updatedAt! > c!.createdAt!).toBe(true)
  })

  it('myAnswers returns only my answers for the games asked about', async () => {
    const a = await demoGames.post(input()), b = await demoGames.post(input())
    if (!a.ok || !b.ok) throw new Error('post failed')
    await demoGames.answer(a.id, 'maybe')
    localStorage.setItem('pickle.session.player_id', 'someone-else')
    await demoGames.answer(b.id, 'going')
    expect(await demoGames.myAnswers(ME, [a.id, b.id])).toEqual({ [a.id]: 'maybe' })
  })
})

describe('answers tapped offline', () => {
  it('answerGame offline queues the answer and reports ok', async () => {
    const r = await demoGames.post(input())
    if (!r.ok) throw new Error(r.error)
    setOnline(false)
    expect(await answerGame(r.id, 'maybe')).toEqual({ ok: true })
    expect(pendingAnswer(r.id)).toBe('maybe')
  })

  it('flushAnswers sends the latest queued answer once and clears it', async () => {
    const sent: [string, string][] = []
    const store = { answer: async (id: string, a: string) => (sent.push([id, a]), { ok: true }) } as unknown as GameStore
    setOnline(false)
    await answerGame('g-1', 'going', store)
    await answerGame('g-1', 'no', store)
    setOnline(true)
    await flushAnswers(store)
    await flushAnswers(store)
    expect(sent).toEqual([['g-1', 'no']])
    expect(pendingAnswer('g-1')).toBeNull()
  })

  it('flushAnswers failure is shown, not lost', async () => {
    const store = {
      answer: async () => ({ ok: false, error: 'This game is over or was cancelled.' }),
    } as unknown as GameStore
    setOnline(false)
    await answerGame('g-2', 'going', store)
    setOnline(true)
    await flushAnswers(store)
    expect(pendingAnswer('g-2')).toBeNull()
    expect(failedAnswer('g-2')).toBe('This game is over or was cancelled.')
  })

  it('a new answer clears an earlier failure', async () => {
    const store = { answer: async () => ({ ok: true }) } as unknown as GameStore
    localStorage.setItem('pickle.gameAnswers', JSON.stringify({ pending: {}, failed: { 'g-3': 'Nope.' } }))
    await answerGame('g-3', 'going', store)
    expect(failedAnswer('g-3')).toBeNull()
  })

  it("on a shared phone, a waiting answer is never sent as the next player", async () => {
    const sent: string[] = []
    const store = {
      answer: async () => {
        sent.push(localStorage.getItem('pickle.session.player_id')!)
        return { ok: true }
      },
    } as unknown as GameStore
    setOnline(false)
    await answerGame('g-4', 'going', store)
    localStorage.setItem('pickle.session.player_id', 'p-mariel') // Switch player
    setOnline(true)
    await flushAnswers(store)
    expect(sent).toEqual([])
    expect(pendingAnswer('g-4')).toBeNull() // not Mariel's answer
    localStorage.setItem('pickle.session.player_id', ME) // Kean signs back in
    expect(pendingAnswer('g-4')).toBe('going')
    await flushAnswers(store)
    expect(sent).toEqual([ME])
  })
})
