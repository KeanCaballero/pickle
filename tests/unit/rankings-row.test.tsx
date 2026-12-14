import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { Result } from '../../src/domain/stats'
import { RankRow } from '../../src/pages/RankingsPage'

const row = (form: Result[], me = false) => render(
  <MemoryRouter>
    <ol><RankRow rank={2} player={{ id: 'p', display_name: 'Kean', avatar: '🥒' }} rating={1016} wins={6} losses={2} form={form} me={me} /></ol>
  </MemoryRouter>,
)

describe('RankRow (M9 Part 3)', () => {
  it('shows the last 5 results as a strip read out in words', () => {
    row(['W', 'W', 'L', 'W', 'W', 'L'])
    expect(screen.getByRole('img', { name: 'Last 5: won, won, lost, won, won' })).toBeInTheDocument()
  })
  it('keeps the record as one piece of text', () => {
    row(['W'])
    expect(screen.getByText('6–2')).toBeInTheDocument()
  })
  it('marks your own row', () => {
    row(['W'], true)
    expect(screen.getByText('You')).toBeInTheDocument()
  })
  it('shows no strip without results', () => {
    row([])
    expect(screen.queryByRole('img', { name: /^last/i })).toBeNull()
  })
})
