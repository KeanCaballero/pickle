import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { demoTournaments } from '../../src/app/tournamentStore'
import { createLocalGroup, createLocalPlayer, joinLocalGroup } from '../../src/db/repo'
import { db } from '../../src/db/schema'
import { newTournament, startTournament, teamId } from '../../src/domain/tournament'

const SESSION_KEY = 'pickle.session.player_id'
const WAIT = { timeout: 30_000 }

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
})

describe('M20C Tournament Spectator view', { timeout: 60_000 }, () => {
  it('renders a read-only live tournament bracket without signing in', async () => {
    const ids: string[] = []
    for (const n of ['Kean', 'Mariel', 'Mark', 'Jay']) {
      ids.push((await createLocalPlayer(db, { display_name: n, avatar: '🥒', pin: '123456' })).id)
    }
    const g = await createLocalGroup(db, { name: 'Sunday Crew', created_by: ids[0]! })
    for (const pid of ids.slice(1)) await joinLocalGroup(db, g.id, pid)

    localStorage.setItem(SESSION_KEY, ids[0]!)
    const base = newTournament({
      name: 'Winter Open',
      startsAt: '2026-12-20T09:00:00Z',
      format: 'double_elim',
      matchFormat: 'singles',
      target: 11,
      courts: 2,
    })
    const created = await demoTournaments.create(g.id, {
      ...base,
      teams: ids.map((pid) => ({ id: teamId([pid]), players: [pid] })),
    })
    if (!created.ok) throw new Error(created.error)
    const loaded = await demoTournaments.load(created.id)
    if (!loaded || loaded === 'offline') throw new Error('missing tournament')
    const started = startTournament(loaded.state)
    await demoTournaments.save(loaded, started, 'live')

    // Sign out completely so we verify public spectator access requires NO session!
    localStorage.removeItem(SESSION_KEY)

    render(
      <MemoryRouter initialEntries={[`/watch/tournament/${created.id}`]}>
        <AppRoutes />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Winter Open' }, WAIT)).toBeInTheDocument()
    expect(screen.getByText(/Spectator view · Sunday Crew/)).toBeInTheDocument()
    expect(screen.getByText('Live now')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Bracket' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /start tournament/i })).toBeNull()
  })

  it('shows a clean not-found card for an unknown spectator link', async () => {
    render(
      <MemoryRouter initialEntries={['/watch/tournament/00000000-0000-0000-0000-000000000000']}>
        <AppRoutes />
      </MemoryRouter>,
    )
    expect(await screen.findByText('Tournament not found.', {}, WAIT)).toBeInTheDocument()
  })
})
