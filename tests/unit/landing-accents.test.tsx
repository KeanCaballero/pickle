import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it } from 'vitest'
import { BorderBeam, FeatureMarquee, NumberTicker, SpotlightCard } from '../../src/pages/landing/MagicAccents'

beforeAll(() => {
  window.matchMedia ??= ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
})

describe('Task 2: Magic UI landing accents', () => {
  it('SpotlightCard updates --mx and --my CSS vars on pointermove without throwing', () => {
    const { container } = render(
      <SpotlightCard className="p-4">
        <p>Spotlight body</p>
      </SpotlightCard>,
    )
    const card = container.firstElementChild as HTMLElement
    fireEvent.pointerMove(card, { clientX: 80, clientY: 40 })
    expect(card.style.getPropertyValue('--mx')).toMatch(/px$/)
    expect(card.style.getPropertyValue('--my')).toMatch(/px$/)
  })

  it('NumberTicker renders target number immediately under reduced motion', () => {
    render(<NumberTicker value={1128} />)
    expect(screen.getByText('1128')).toBeInTheDocument()
  })

  it('FeatureMarquee renders all items cleanly with no .uppercase styling and BorderBeam mounts safely', () => {
    const items = ['Side-out 0-0-2', 'Double elim brackets', 'Courtside voice announcer']
    const { container } = render(
      <div>
        <BorderBeam />
        <FeatureMarquee items={items} />
      </div>,
    )
    expect(container.querySelector('.uppercase')).toBeNull()
    for (const label of items) {
      expect(screen.getAllByText(label).length).toBeGreaterThanOrEqual(1)
    }
  })
})
