import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LineChart } from '../../src/components/LineChart'

describe('LineChart (M9 Part 3)', () => {
  it('labels the value axis and the game axis, and says where the line ends', () => {
    render(<LineChart title="PickleRank" label="Rating after each game" series={[{ name: 'Kean', values: [1000, 1016, 1032], className: 'stroke-accent' }]} />)
    expect(screen.getByText('1032', { selector: '[data-axis] *, [data-axis]' })).toBeInTheDocument()
    expect(screen.getByText('1000', { selector: '[data-axis] *, [data-axis]' })).toBeInTheDocument()
    expect(screen.getByText('First game')).toBeInTheDocument()
    expect(screen.getByText('Latest')).toBeInTheDocument()
    expect(screen.getByText(/now 1032 · \+32 since first game/i)).toBeInTheDocument()
    expect(screen.queryByText(/→/)).toBeNull()
  })
  it('a percentage chart says only where it is now', () => {
    render(<LineChart title="Win rate" label="Win rate" series={[{ name: 'Win rate', values: [0.5, 0.6], className: 'stroke-win' }]} min={0} max={1} format={(n) => `${Math.round(n * 100)}%`} />)
    expect(screen.getByText('Now 60%')).toBeInTheDocument()
    expect(screen.getByText('100%')).toBeInTheDocument()
    expect(screen.getByText('0%')).toBeInTheDocument()
  })
})
