import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { createLocalGroup, createLocalPlayer, enterFinalScore, joinLocalGroup, startMatch } from '../../src/db/repo'
import { db } from '../../src/db/schema'

const SESSION_KEY = 'pickle.session.player_id'
const id: Record<string, string> = {}
const WAIT = { timeout: 30_000 }
let groupId = ''
let matchId = ''

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  for (const n of ['Kean', 'Mariel', 'Mark', 'Jay']) {
    id[n] = (await createLocalPlayer(db, { display_name: n, avatar: '🥒', pin: '123456' })).id
  }
  groupId = (await createLocalGroup(db, { name: 'Crew', created_by: id.Kean! })).id
  for (const n of ['Mariel', 'Mark', 'Jay']) await joinLocalGroup(db, groupId, id[n]!)

  const m = await startMatch(db, {
    group_id: groupId,
    scorer_id: id.Kean!,
    format: 'doubles',
    target_points: 11,
    win_by: 2,
    teams: { A: [id.Kean!, id.Mariel!], B: [id.Mark!, id.Jay!] },
  })
  await enterFinalScore(db, m.id, id.Kean!, { A: 11, B: 9 })
  matchId = m.id
  localStorage.setItem(SESSION_KEY, id.Kean!)
})

const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)

describe('M18 + M19 Kudos & Particle FX UI', { timeout: 90_000 }, () => {
  it('gives post-game kudos to match players and displays them on their profile', async () => {
    const user = userEvent.setup()
    const { unmount } = at(`/matches/${matchId}`)
    await user.click(await screen.findByRole('button', { name: 'Give kudos' }, WAIT))
    const dialog = await screen.findByRole('dialog', { name: 'Give kudos' }, WAIT)

    await user.click(within(dialog).getByRole('tab', { name: /Mariel/ }))
    await user.click(within(dialog).getByRole('button', { name: /Soft Game/ }))
    await user.click(within(dialog).getByRole('radio', { name: 'Community' }))
    await user.click(within(dialog).getByRole('button', { name: /Sportsmanship/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Done' }))

    unmount()
    at(`/players/${id.Mariel}`)
    const kudosSection = await screen.findByRole('region', { name: 'Kudos' }, WAIT)
    expect(await within(kudosSection).findByText('2 received', {}, WAIT)).toBeInTheDocument()
    const topKudos = within(kudosSection).getByRole('list', { name: 'Top kudos' })
    expect(within(topKudos).getByText('Soft Game')).toBeInTheDocument()
    expect(within(topKudos).getByText('Sportsmanship')).toBeInTheDocument()
  })

  it('opens the Particle FX gallery on Me, previews locked FX live, and equips unlocked FX', async () => {
    const user = userEvent.setup()
    at('/me')
    const btn = await screen.findByRole('button', { name: 'Visual FX' }, WAIT)
    await user.click(btn)

    const dialog = await screen.findByRole('dialog', { name: 'Particle FX' }, WAIT)
    expect(within(dialog).getByText('Solar Embers')).toBeInTheDocument()
    expect(within(dialog).getByText('Void Aurora')).toBeInTheDocument()

    // Preview a locked mythic FX live in the preview header with its mythic aura frame
    await user.click(within(dialog).getByRole('button', { name: 'Preview Void Aurora' }))
    const previewStage = within(dialog).getByLabelText('Live preview: Void Aurora')
    expect(previewStage).toBeInTheDocument()
    expect(previewStage).toHaveAttribute('data-preview-rarity', 'mythic')
    expect(previewStage.className).toContain('pk-aura-mythic')
    expect(within(dialog).getByText('Preview · Locked')).toBeInTheDocument()

    // Kean earned Nail-biter (Rare, Level 3) so Frost Shards is equipped by default and Verdant Spores can be equipped
    expect(within(dialog).getByText('Equipped')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Equip Verdant Spores' }))
    expect(within(dialog).getByLabelText('Live preview: Verdant Spores')).toBeInTheDocument()
    expect(within(dialog).getByText('Active on profile')).toBeInTheDocument()

    // Profile card aura color switches to match the equipped FX rarity (common = green, not stuck on rare/mythic)
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    const auraCard = document.querySelector('[data-aura]')
    expect(auraCard).toHaveAttribute('data-aura', 'common')
  })

  it('shows the Visual FX gallery button even for players with zero badges', async () => {
    const user = userEvent.setup()
    localStorage.setItem(SESSION_KEY, id.Jay!)
    at('/me')
    const btn = await screen.findByRole('button', { name: 'Visual FX' }, WAIT)
    await user.click(btn)
    const dialog = await screen.findByRole('dialog', { name: 'Particle FX' }, WAIT)
    expect(within(dialog).getByText(/0\/15 kudos/)).toBeInTheDocument()
  })
})
