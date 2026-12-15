import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppLayout } from '../../src/app/AppLayout'
import { GroupCodeCard } from '../../src/app/groups'
import { savePendingJoin, takePendingJoin } from '../../src/app/pendingJoin'
import { SessionProvider } from '../../src/app/session'
import { createLocalGroup, createLocalPlayer } from '../../src/db/repo'
import { db, type GroupRow } from '../../src/db/schema'
import { JoinPage } from '../../src/pages/JoinPage'

const SESSION_KEY = 'pickle.session.player_id'
let me = ''
let group: GroupRow

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  sessionStorage.clear()
  const host = await createLocalPlayer(db, { display_name: 'Kean', avatar: '🥒', pin: '123456' })
  me = (await createLocalPlayer(db, { display_name: 'Mariel', avatar: '🥒', pin: '123456' })).id
  // Demo mode has no codes: a group's name is its code.
  group = await createLocalGroup(db, { name: 'ABC234', created_by: host.id })
})

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname}</p>
}

const renderAt = (path: string) =>
  render(
    <SessionProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/join/:code" element={<JoinPage />} />
          <Route element={<AppLayout />}>
            <Route path="/home" element={<p>Home</p>} />
            <Route path="/groups/:id" element={<p>Group page</p>} />
            <Route path="/groups" element={<p>Groups</p>} />
          </Route>
          <Route path="/profiles" element={<p>Profiles</p>} />
        </Routes>
        <Where />
      </MemoryRouter>
    </SessionProvider>,
  )

describe('invite card', () => {
  it('shows a QR code and the join link', async () => {
    render(<MemoryRouter><GroupCodeCard group={group} code="ABC234" /></MemoryRouter>)
    expect(await screen.findByRole('img', { name: `QR code to join ${group.name}` })).toBeInTheDocument()
    expect(screen.getByText(/\/join\/ABC234$/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Share link' })).toBeInTheDocument()
  })
})

describe('demo invite', () => {
  it("the group's name is its code, so the QR link joins it", async () => {
    const user = userEvent.setup()
    localStorage.setItem(SESSION_KEY, me)
    render(<MemoryRouter><GroupCodeCard group={group} /></MemoryRouter>)
    await user.click(screen.getByRole('button', { name: 'Show group code' }))
    expect(await screen.findByRole('img', { name: `QR code to join ${group.name}` })).toBeInTheDocument()
    expect(screen.getByText(/\/join\/ABC234$/)).toBeInTheDocument()
  })
})

describe('join link', () => {
  it('with no one signed in, keeps the code and goes to sign in', async () => {
    renderAt('/join/ABC234')
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/profiles'))
    expect(takePendingJoin()).toBe('ABC234')
  })

  it('after signing in, a kept code resumes the join and is cleared', async () => {
    localStorage.setItem(SESSION_KEY, me)
    savePendingJoin('ABC234')
    renderAt('/home')
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(`/groups/${group.id}`))
    expect(takePendingJoin()).toBeNull()
  })

  it('signed in, joins the group and opens it', async () => {
    localStorage.setItem(SESSION_KEY, me)
    renderAt('/join/ABC234')
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(`/groups/${group.id}`))
    expect(await db.group_members.get([group.id, me])).toBeTruthy()
  })

  it('a wrong code shows the error and a way to enter one', async () => {
    const user = userEvent.setup()
    localStorage.setItem(SESSION_KEY, me)
    renderAt('/join/NOPE99')
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Enter a code' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/groups')
  })
})
