import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Live overall data, with a server that can't be reached.
vi.mock('../../src/sync/overall', async (orig) => {
  const real = await orig<typeof import('../../src/sync/overall')>()
  const { db } = await import('../../src/db/schema')
  const down = () => Promise.reject(new Error('offline'))
  return { ...real, overall: real.makeOverall(db, { overall: down, history: down, playerGroups: down, recompute: down }) }
})

const { AppRoutes } = await import('../../src/app/App')
const { db } = await import('../../src/db/schema')
const { createLocalPlayer } = await import('../../src/db/repo')

const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  const me = await createLocalPlayer(db, { display_name: 'Kean', avatar: '🥒', pin: '123456' })
  localStorage.setItem('pickle.session.player_id', me.id)
})

describe('Overall rankings offline', () => {
  it('asks to connect when nothing is cached', async () => {
    at('/rankings')
    expect(await screen.findByText('Connect to see overall rankings.')).toBeInTheDocument()
  })

  it('shows the last copy with when it was updated', async () => {
    const updatedAt = new Date(Date.now() - 5 * 60000).toISOString()
    const data = [{ player: { id: 'p-x', display_name: 'Xena', avatar: '🎾' }, rating: 1032, wins: 2, losses: 0, streak: 2, form: 'WW' }]
    await db.meta.put({ key: 'overall', value: JSON.stringify({ data, updatedAt }) })
    at('/rankings')
    expect(await screen.findByRole('link', { name: /xena/i })).toHaveAttribute('href', '/players/p-x')
    expect(screen.getByText(/updated 5 min ago/i)).toBeInTheDocument()
  })
})
