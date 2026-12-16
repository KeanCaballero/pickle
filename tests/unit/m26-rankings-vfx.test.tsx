import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { RankRow } from '../../src/pages/RankingsPage'

describe('M26 Top-10 Rankings VFX Banner Flex', () => {
  const player = { id: 'p1', display_name: 'Kean', avatar: '👑' }

  it('mounts compact VFX banner inside Top 10 rows and gives #1 a gold Crown badge', () => {
    const { container } = render(
      <MemoryRouter>
        <ol>
          <RankRow
            rank={1}
            player={player}
            rating={1148}
            wins={14}
            losses={2}
            form={['W', 'W', 'W', 'W', 'W']}
            me
            fxId="phoenix-overdrive"
            fxRarity="mythic"
          />
        </ol>
      </MemoryRouter>,
    )
    expect(container.querySelector('[data-rank-vfx="phoenix-overdrive"]')).not.toBeNull()
    expect(container.querySelector('canvas')).not.toBeNull()
    expect(screen.getByLabelText('Rank 1 champion')).toBeInTheDocument()
  })

  it('caps live VFX canvases strictly to Top 10 so rank #11+ never lags', () => {
    const { container } = render(
      <MemoryRouter>
        <ol>
          <RankRow
            rank={11}
            player={{ id: 'p11', display_name: 'Player 11', avatar: '🥒' }}
            rating={980}
            wins={4}
            losses={6}
            form={['L', 'W']}
            me={false}
            fxId="phoenix-overdrive"
            fxRarity="mythic"
          />
        </ol>
      </MemoryRouter>,
    )
    expect(container.querySelector('[data-rank-vfx]')).toBeNull()
    expect(container.querySelector('canvas')).toBeNull()
  })

  it('shows rarity aura glow fallback on Top 10 rows when no custom VFX is equipped', () => {
    const { container } = render(
      <MemoryRouter>
        <ol>
          <RankRow
            rank={2}
            player={{ id: 'p2', display_name: 'Mariel', avatar: '🌊' }}
            rating={1112}
            wins={10}
            losses={3}
            form={['W', 'W']}
            me={false}
            fxId={null}
            fxRarity="epic"
          />
        </ol>
      </MemoryRouter>,
    )
    expect(container.querySelector('canvas')).toBeNull()
    expect(container.querySelector('[data-rank-aura="epic"]')).not.toBeNull()
  })
})
