import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RivalryPanel } from '../../src/components/RivalryPanel'
import { ShareCardSheet } from '../../src/components/ShareCardSheet'
import { rivalrySummary, type RivalryMatch } from '../../src/domain/rivalry'
import { buildMatchCard } from '../../src/domain/shareCard'

afterEach(cleanup)

describe('M15 Rivalry & Share UI', () => {
  it('renders RivalryPanel with against vs together, singles vs doubles, recent results, and incomplete notice', async () => {
    const user = userEvent.setup()
    const onShare = vi.fn()
    const matches: RivalryMatch[] = [
      {
        id: 'm1',
        finished_at: '2026-12-10T10:00:00Z',
        format: 'singles',
        groupId: 'g1',
        score_a: 11,
        score_b: 7,
        winner: 'A',
        teams: { A: ['me'], B: ['sam'] },
      },
      {
        id: 'm2',
        finished_at: '2026-12-11T10:00:00Z',
        format: 'doubles',
        groupId: 'g1',
        score_a: 9,
        score_b: 11,
        winner: 'B',
        teams: { A: ['me', 'ana'], B: ['sam', 'jay'] },
      },
      {
        id: 'm3',
        finished_at: '2026-12-12T10:00:00Z',
        format: 'singles',
        groupId: 'g1',
        score_a: 11,
        score_b: 8,
        winner: 'A',
        teams: { A: ['me'], B: ['sam'] },
      },
      {
        id: 'm4',
        finished_at: '2026-12-13T10:00:00Z',
        format: 'doubles',
        groupId: 'g1',
        score_a: 11,
        score_b: 4,
        winner: 'A',
        teams: { A: ['me', 'sam'], B: ['ana', 'jay'] },
      },
    ]
    const summary = rivalrySummary('me', 'sam', matches)
    render(<RivalryPanel meName="Kean" themName="Sam" summary={summary} incomplete onShare={onShare} />)

    expect(screen.getByRole('heading', { name: 'Kean vs Sam' })).toBeInTheDocument()
    expect(screen.getByText('Close rivalry')).toBeInTheDocument()
    expect(screen.getByText('2–1')).toBeInTheDocument()
    expect(screen.getByText('1–0')).toBeInTheDocument()
    expect(screen.getByText(/11–8/)).toBeInTheDocument()
    expect(screen.getByText(/Based on loaded history/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Share Kean vs Sam rivalry' }))
    expect(onShare).toHaveBeenCalledTimes(1)
  })

  it('opens ShareCardSheet preview and toggles between Portrait 4:5 and Square 1:1', async () => {
    const user = userEvent.setup()
    const card = buildMatchCard({
      completed: true,
      format: 'doubles',
      finishedAt: '2026-12-12T10:00:00Z',
      winner: 'A',
      teamA: ['Kean', 'Ana'],
      teamB: ['Sam', 'Jay'],
      scoreA: 11,
      scoreB: 7,
      groupName: 'Sunday Crew',
    })!
    render(<ShareCardSheet card={card} onClose={() => {}} />)

    const img = screen.getByRole('img', { name: 'Share card preview' }) as HTMLImageElement
    expect(img.src).toContain('data:image/svg+xml')
    expect(decodeURIComponent(img.src)).toContain('height="1350"')

    await user.click(screen.getByRole('radio', { name: 'Square 1:1' }))
    expect(decodeURIComponent(img.src)).toContain('height="1080"')
    expect(screen.getByRole('button', { name: 'Download PNG' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Share' })).toBeInTheDocument()
  })
})
