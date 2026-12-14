import { render, screen } from '@testing-library/react'
import { lazy } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AppLayout } from '../../src/app/AppLayout'
import { SessionProvider } from '../../src/app/session'
import { AppSkeleton } from '../../src/ui'

const Never = lazy(() => new Promise<never>(() => {}))

describe('loading placeholders (M9)', () => {
  it('keeps the tabs and shows a placeholder while a page loads', async () => {
    render(
      <SessionProvider>
      <MemoryRouter initialEntries={['/home']}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/home" element={<Never />} />
          </Route>
        </Routes>
      </MemoryRouter>
      </SessionProvider>,
    )
    expect(await screen.findByRole('status', { name: 'Loading' })).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument()
  })

  it('the app shell fallback is not empty', () => {
    render(<AppSkeleton />)
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
  })
})
