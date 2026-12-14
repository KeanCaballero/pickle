import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { Form } from '../../src/components/Form'
import { Button, Chip, EmptyState, Field, ListRow, List, PageHeader, Segmented, Tabs } from '../../src/ui'

const inRouter = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>)

describe('ui kit (M9)', () => {
  it('Segmented is a radio group you can click and arrow through', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    function Demo() {
      const [v, setV] = useState('system')
      return <Segmented label="Appearance" value={v} options={[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']]} onChange={(x) => { setV(x); onChange(x) }} />
    }
    render(<Demo />)
    expect(screen.getByRole('radiogroup', { name: 'Appearance' })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Light' }))
    expect(onChange).toHaveBeenLastCalledWith('light')
    expect(screen.getByRole('radio', { name: 'Light' })).toHaveAttribute('aria-checked', 'true')
    await user.keyboard('{ArrowRight}')
    expect(onChange).toHaveBeenLastCalledWith('dark')
    expect(screen.getByRole('radio', { name: 'Dark' })).toHaveFocus()
  })

  it('Tabs scroll rather than clip, and each tab is a full-size target', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Tabs label="Group" value="rankings" onChange={onChange} tabs={[{ id: 'rankings', label: 'Rankings' }, { id: 'matches', label: 'Matches' }, { id: 'tournaments', label: 'Tournaments' }, { id: 'members', label: 'Members' }]} />)
    const list = screen.getByRole('tablist', { name: 'Group' })
    expect(list.className).toMatch(/overflow-x-auto/)
    for (const t of screen.getAllByRole('tab')) expect(t.className).toMatch(/min-h-11/)
    expect(screen.getByRole('tab', { name: 'Rankings' })).toHaveAttribute('aria-selected', 'true')
    await user.click(screen.getByRole('tab', { name: 'Members' }))
    expect(onChange).toHaveBeenCalledWith('members')
  })

  it('Button with to is a link; loading makes it busy and disabled', () => {
    const { rerender } = inRouter(<Button to="/play" icon={Plus}>New match</Button>)
    expect(screen.getByRole('link', { name: 'New match' })).toHaveAttribute('href', '/play')
    rerender(<MemoryRouter><Button loading>Save</Button></MemoryRouter>)
    const b = screen.getByRole('button', { name: 'Save' })
    expect(b).toHaveAttribute('aria-busy', 'true')
    expect(b).toBeDisabled()
  })

  it('Button with href is a plain link (same page or another site)', () => {
    render(<Button variant="quiet" href="#how">See how it works</Button>)
    expect(screen.getByRole('link', { name: 'See how it works' })).toHaveAttribute('href', '#how')
  })

  it('ListRow with to makes the whole row one link', () => {
    inRouter(<List label="Groups"><ListRow to="/groups/1" title="Sunday Crew" subtitle="6 members" chevron /></List>)
    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(1)
    expect(links[0]).toHaveAccessibleName(/Sunday Crew/)
    expect(screen.getByRole('list', { name: 'Groups' })).toBeInTheDocument()
  })

  it('form chips read the results in words', () => {
    render(<Form form={['W', 'L', 'W']} label="Last 3" />)
    expect(screen.getByLabelText('Last 3: won, lost, won')).toBeInTheDocument()
  })

  it('Chip can carry a spoken label', () => {
    render(<Chip tone="win" label="Win">W</Chip>)
    expect(screen.getByLabelText('Win')).toHaveTextContent('W')
  })

  it('PageHeader renders one h1 and a named back link', () => {
    inRouter(<PageHeader title="Groups" back={{ to: '/home', label: 'Home' }} />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1, name: 'Groups' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Home' })).toHaveAttribute('href', '/home')
  })

  it('Field links its hint and error to the input', () => {
    render(<Field id="n" label="Name" error="Pick a name." />)
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription('Pick a name.')
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true')
  })

  it('EmptyState shows its one action', () => {
    inRouter(<EmptyState icon={Plus} title="No games yet." action={<Button to="/play">New match</Button>} />)
    expect(screen.getByText('No games yet.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'New match' })).toBeInTheDocument()
  })
})
