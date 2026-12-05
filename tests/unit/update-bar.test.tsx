import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { PwaUpdate, UpdateBar } from '../../src/components/UpdateBar'

const pwa = vi.hoisted(() => ({ needRefresh: true, update: vi.fn() }))
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [pwa.needRefresh, vi.fn()],
    offlineReady: [false, vi.fn()],
    updateServiceWorker: pwa.update,
  }),
}))

describe('UpdateBar', () => {
  it('shows "New version" with a Reload button when needRefresh', async () => {
    const onReload = vi.fn()
    render(<UpdateBar needRefresh onReload={onReload} onDismiss={vi.fn()} />)
    expect(screen.getByRole('status')).toHaveTextContent(/new version/i)
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }))
    expect(onReload).toHaveBeenCalledTimes(1)
  })

  it('renders nothing when needRefresh is false', () => {
    render(<UpdateBar needRefresh={false} onReload={vi.fn()} onDismiss={vi.fn()} />)
    expect(screen.queryByRole('status')).toBeNull()
  })
})

describe('PwaUpdate', () => {
  it('hides the bar on the score screen', () => {
    render(<MemoryRouter initialEntries={['/matches/m1/score']}><PwaUpdate /></MemoryRouter>)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('shows the bar elsewhere and reloads only when tapped', async () => {
    render(<MemoryRouter initialEntries={['/home']}><PwaUpdate /></MemoryRouter>)
    expect(screen.getByRole('status')).toHaveTextContent(/new version/i)
    expect(pwa.update).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }))
    expect(pwa.update).toHaveBeenCalledWith(true)
  })
})
