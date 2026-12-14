import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { createLocalGroup, createLocalPlayer, joinLocalGroup, startMatch } from '../../src/db/repo'
import { db } from '../../src/db/schema'

let spoken: string[] = []
let matchId = ''

beforeEach(async () => {
  spoken = []
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} lang = '' })
  vi.stubGlobal('speechSynthesis', { speak: (u: { text: string }) => spoken.push(u.text), cancel: () => {} })
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  const ids: string[] = []
  for (const n of ['Kean', 'Alex', 'Mark', 'Jay']) ids.push((await createLocalPlayer(db, { display_name: n, avatar: '🥒', pin: '123456' })).id)
  const g = await createLocalGroup(db, { name: 'Crew', created_by: ids[0]! })
  for (const p of ids.slice(1)) await joinLocalGroup(db, g.id, p)
  const m = await startMatch(db, { group_id: g.id, scorer_id: ids[0]!, format: 'doubles', target_points: 11, win_by: 2, teams: { A: [ids[0]!, ids[1]!], B: [ids[2]!, ids[3]!] }, numbering: 'local' })
  matchId = m.id
  localStorage.setItem('pickle.session.player_id', ids[0]!)
})
afterEach(() => vi.unstubAllGlobals())

const open = () => render(<MemoryRouter initialEntries={[`/matches/${matchId}/score`]}><AppRoutes /></MemoryRouter>)
const call = async (text: string) => expect(await screen.findByLabelText(`Score call ${text}`)).toBeInTheDocument()

describe('score announcer on the scoring screen', { timeout: 60_000 }, () => {
  it('is off by default: rallies are not spoken', async () => {
    const user = userEvent.setup()
    open()
    expect(await screen.findByRole('button', { name: 'Announce score' }, { timeout: 20_000 })).toHaveAttribute('aria-pressed', 'false')
    await user.click(screen.getByRole('button', { name: /rally won by kean/i }))
    await call('1-0-2')
    expect(spoken).toEqual([])
  })

  it('once on, speaks each rally and corrections, and the phone remembers it', async () => {
    const user = userEvent.setup()
    open()
    await user.click(await screen.findByRole('button', { name: 'Announce score' }, { timeout: 20_000 }))
    expect(spoken).toEqual(['Announcer on'])
    await user.click(screen.getByRole('button', { name: /rally won by kean/i }))
    await call('1-0-2')
    await vi.waitFor(() => expect(spoken).toContain('1, 0, 2.'))
    await user.click(screen.getByRole('button', { name: /undo/i }))
    await call('0-0-2')
    await vi.waitFor(() => expect(spoken).toContain('Correction. 0, 0, 2.'))

    cleanup()
    open()
    expect(await screen.findByRole('button', { name: 'Announce score' }, { timeout: 20_000 })).toHaveAttribute('aria-pressed', 'true')
  })
})
