import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useActivity } from '../../src/app/activity'
import type { GameStore } from '../../src/app/gameStore'
import { SessionProvider } from '../../src/app/session'
import { db } from '../../src/db/schema'

function emptyGameStore(): GameStore {
  return {
    list: async () => [],
    load: async () => null,
    post: async () => ({ ok: false, error: 'unused' }),
    edit: async () => ({ ok: true }),
    answer: async () => ({ ok: true }),
    cancel: async () => ({ ok: true }),
    myAnswers: async () => ({}),
    watch: () => () => {},
  }
}

function ActivityProbe({ store }: { store: GameStore }) {
  const items = useActivity(store)
  return <div data-testid="state">{items === undefined ? 'loading' : `loaded:${items.length}`}</div>
}

describe('useActivity empty scheduled games regression', () => {
  beforeEach(async () => {
    localStorage.clear()
    await db.delete()
    await db.open()
    await db.players.add({ id: 'p1', display_name: 'QA Demo', avatar: '👑', created_at: '2026-12-01T00:00:00Z' })
    await db.groups.add({ id: 'g1', name: 'Crew', created_by: 'p1', created_at: '2026-12-01T00:00:00Z' })
    await db.group_members.add({ group_id: 'g1', player_id: 'p1', role: 'host', joined_at: '2026-12-01T00:00:00Z' })
    localStorage.setItem('pickle.session.player_id', 'p1')
  })

  it('resolves instead of staying undefined when a player has zero scheduled games', async () => {
    const store = emptyGameStore()
    render(
      <SessionProvider>
        <ActivityProbe store={store} />
      </SessionProvider>,
    )

    await waitFor(
      () => {
        expect(screen.getByTestId('state').textContent).toMatch(/^loaded:/)
      },
      { timeout: 3000 },
    )
  })
})
