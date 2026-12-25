import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MobileNavProvider } from '../../src/app/navContext'
import { SessionProvider } from '../../src/app/session'
import { triggerAppTourReplay, WELCOME_REPLAY_EVENT } from '../../src/app/tourEvents'
import { AppTour } from '../../src/components/AppTour'
import { OnboardingWalkthrough, QuickStartCard } from '../../src/components/OnboardingFlow'
import { APP_TOUR_STEPS, computeQuickStart } from '../../src/domain/onboarding'
import { buildPlayerDataExport, exportFilename, loadPrivacySettings, savePrivacySettings } from '../../src/domain/privacy'

beforeEach(() => {
  localStorage.clear()
})

describe('M28 First-Time Player Onboarding & Quick Start', () => {
  it('computes 4-step Quick Start progress from profile -> group -> invite -> match', () => {
    const s1 = computeQuickStart({ hasGroup: false, maxGroupMembers: 0, matchCount: 0 })
    expect(s1.completed).toBe(1)
    expect(s1.allDone).toBe(false)

    const s2 = computeQuickStart({ hasGroup: true, firstGroupId: 'g1', maxGroupMembers: 1, matchCount: 0 })
    expect(s2.completed).toBe(2)

    const s3 = computeQuickStart({ hasGroup: true, firstGroupId: 'g1', maxGroupMembers: 4, matchCount: 1 })
    expect(s3.completed).toBe(4)
    expect(s3.allDone).toBe(true)
  })

  it('steps through all 3 athletic onboarding slides and marks seen on finish', async () => {
    const user = userEvent.setup()
    let closed = false
    render(
      <OnboardingWalkthrough open playerId="p1" onClose={() => { closed = true }} />,
    )
    const dialog = screen.getByRole('dialog', { name: 'Welcome to PICKLE' })
    expect(within(dialog).getByText(/Find your court/i)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Next' }))
    expect(within(dialog).getByText(/Connect & invite friends/i)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Next' }))
    expect(within(dialog).getByText(/Track PickleRank/i)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: /Let’s play/i }))
    expect(closed).toBe(true)
    expect(localStorage.getItem('pickle.onboarding.seen.v1.p1')).toBe('1')
  })

  it('renders Quick Start checklist on /home and hides once dismissed', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <QuickStartCard
          playerId="p1"
          hasGroup={false}
          maxGroupMembers={0}
          matchCount={0}
          onReplayTour={() => {}}
        />
      </MemoryRouter>,
    )
    expect(screen.getByText('Quick start')).toBeInTheDocument()
    expect(screen.getByText('1/4')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Dismiss quick start' }))
    expect(screen.queryByText('Quick start')).not.toBeInTheDocument()
  })

  it('launches the 6-step interactive spotlight tutorial via triggerAppTourReplay and steps through all slides', async () => {
    const user = userEvent.setup()
    const onWelcome = vi.fn()
    window.addEventListener(WELCOME_REPLAY_EVENT, onWelcome)

    render(
      <MemoryRouter initialEntries={['/home']}>
        <SessionProvider>
          <MobileNavProvider>
            <div data-tour="new-match">New match</div>
            <AppTour />
          </MobileNavProvider>
        </SessionProvider>
      </MemoryRouter>,
    )

    expect(screen.queryByRole('dialog', { name: 'PICKLE interactive tutorial' })).not.toBeInTheDocument()

    act(() => {
      triggerAppTourReplay()
    })

    const dialog = await screen.findByRole('dialog', { name: 'PICKLE interactive tutorial' })
    expect(within(dialog).getByText(APP_TOUR_STEPS[0]!.title)).toBeInTheDocument()

    for (let i = 1; i < APP_TOUR_STEPS.length; i++) {
      await user.click(within(dialog).getByRole('button', { name: /Next/i }))
      expect(within(dialog).getByText(APP_TOUR_STEPS[i]!.title)).toBeInTheDocument()
    }

    await user.click(within(dialog).getByRole('button', { name: /Back/i }))
    expect(within(dialog).getByText(APP_TOUR_STEPS[APP_TOUR_STEPS.length - 2]!.title)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: /Next/i }))
    await user.click(within(dialog).getByRole('button', { name: /Got it!/i }))
    expect(screen.queryByRole('dialog', { name: 'PICKLE interactive tutorial' })).not.toBeInTheDocument()

    // Reopen and verify quick switch to Welcome tour
    act(() => {
      triggerAppTourReplay()
    })
    const reopened = await screen.findByRole('dialog', { name: 'PICKLE interactive tutorial' })
    await user.click(within(reopened).getByRole('button', { name: /Welcome tour/i }))
    await new Promise((r) => setTimeout(r, 180))
    expect(onWelcome).toHaveBeenCalledTimes(1)
    window.removeEventListener(WELCOME_REPLAY_EVENT, onWelcome)
  })

  it('offers Live tour handoff on the final slide of OnboardingWalkthrough', async () => {
    const user = userEvent.setup()
    const onStartLive = vi.fn()
    render(
      <OnboardingWalkthrough open playerId="p2" onClose={() => {}} onStartInteractiveTour={onStartLive} />,
    )
    const dialog = screen.getByRole('dialog', { name: 'Welcome to PICKLE' })
    await user.click(within(dialog).getByRole('button', { name: 'Next' }))
    await user.click(within(dialog).getByRole('button', { name: 'Next' }))
    await user.click(within(dialog).getByRole('button', { name: /Live tour/i }))
    await new Promise((r) => setTimeout(r, 180))
    expect(onStartLive).toHaveBeenCalledTimes(1)
  })
})

describe('M28 Player Privacy & Safe Data Export', () => {
  it('persists privacy settings per player', () => {
    savePrivacySettings('p1', {
      showOnOverallRankings: false,
      showRankingsVfx: false,
      allowKudos: true,
    })
    expect(loadPrivacySettings('p1')).toEqual({
      showOnOverallRankings: false,
      showRankingsVfx: false,
      allowKudos: true,
    })
  })

  it('builds a clean JSON data export without PINs, hashes, or join codes', () => {
    const out = buildPlayerDataExport({
      player: {
        id: 'p1',
        display_name: 'Kean',
        avatar: '👑',
        created_at: '2026-01-01T00:00:00Z',
        equipped_fx: 'phoenix-overdrive',
        pin_hash: 'SECRET_HASH',
        pin: '246810',
      },
      privacy: { showOnOverallRankings: true, showRankingsVfx: true, allowKudos: true },
      groups: [{ id: 'g1', name: 'Crew', created_at: '2026-01-02T00:00:00Z', join_code: 'SECRET1' }],
      matches: [
        { id: 'm1', group_id: 'g1', format: 'doubles', status: 'completed', score_a: 11, score_b: 7, winner: 'A', finished_at: '2026-01-03T00:00:00Z' },
        { id: 'm2', group_id: 'g1', format: 'singles', status: 'active', score_a: 5, score_b: 3, winner: null, finished_at: null },
      ],
      now: new Date('2026-12-16T00:00:00Z'),
    })

    const raw = JSON.stringify(out)
    expect(raw).not.toContain('SECRET_HASH')
    expect(raw).not.toContain('246810')
    expect(raw).not.toContain('SECRET1')
    expect(out.summary).toEqual({ total_groups: 1, completed_matches: 1 })
    expect(exportFilename('QA Demo!', new Date('2026-12-16T00:00:00Z'))).toBe('pickle-data-qa-demo-2026-12-16.json')
  })
})
