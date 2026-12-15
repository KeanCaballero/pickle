import { act, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { channels, mockSupabase } = vi.hoisted(() => {
  const channels = new Map<string, { subscribed: boolean }>()
  const mockSupabase = {
    from: () => ({
      select: () => ({
        order: () => ({ limit: () => Promise.resolve({ data: [], error: null }) }),
        eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: null }) }),
      }),
    }),
    channel(name: string) {
      let state = channels.get(name)
      if (!state) {
        state = { subscribed: false }
        channels.set(name, state)
      }
      const ch = {
        name,
        on(type: string) {
          if (type === 'postgres_changes' && state!.subscribed) {
            throw new Error(`cannot add \`postgres_changes\` callbacks for realtime:${name} after \`subscribe()\`.`)
          }
          return ch
        },
        subscribe() {
          state!.subscribed = true
          return ch
        },
      }
      return ch
    },
    removeChannel(ch: { name: string }) {
      channels.delete(ch.name)
      return Promise.resolve('ok')
    },
  }
  return { channels, mockSupabase }
})

vi.mock('../../src/lib/supabase', () => ({
  supabase: mockSupabase,
  isDemoMode: false,
}))

import { useKudos } from '../../src/app/kudos'
import { useEquippedFx } from '../../src/app/particleFx'

function KudosConsumer() {
  useKudos()
  return <div>kudos</div>
}

function FxConsumer({ id }: { id: string }) {
  useEquippedFx(id, { level: 1, tier: 'common', label: 'Starter aura', badgeTitle: 'First win', xp: 100 })
  return <div>fx</div>
}

afterEach(() => {
  channels.clear()
})

describe('Realtime channel collision regressions (M20 hotfix)', () => {
  it('mounts multiple useKudos consumers simultaneously without throwing on Supabase channel reuse', async () => {
    await act(async () => {
      expect(() =>
        render(
          <>
            <KudosConsumer />
            <KudosConsumer />
          </>,
        ),
      ).not.toThrow()
      await Promise.resolve()
    })
  })

  it('mounts multiple useEquippedFx consumers for the same player without throwing on Supabase channel reuse', async () => {
    await act(async () => {
      expect(() =>
        render(
          <>
            <FxConsumer id="player-1" />
            <FxConsumer id="player-1" />
          </>,
        ),
      ).not.toThrow()
      await Promise.resolve()
    })
  })
})
