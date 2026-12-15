import { useState } from 'react'
import { useKudos } from '../app/kudos'
import type { KudosCategory } from '../domain/kudos'
import { Button, Segmented } from '../ui'
import { Sheet } from './Sheet'

type KudosFilter = 'all' | KudosCategory

/** Received Kudos summary shown on a player's profile (M18). */
export function ProfileKudos({ playerId }: { playerId: string }) {
  const { summaryFor } = useKudos()
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState<KudosFilter>('all')
  const summary = summaryFor(playerId)

  const shown = summary.byTag.filter((item) => filter === 'all' || item.tag.category === filter)

  return (
    <section className="mt-6" aria-labelledby="kudos-title">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id="kudos-title" className="text-[0.9375rem] font-semibold">Kudos</h2>
        <span className="flex-1 text-[0.9375rem] text-muted">{summary.total} received</span>
        {summary.total > 0 && (
          <Button variant="quiet" size="md" onClick={() => setOpen(true)}>See all</Button>
        )}
      </div>

      {summary.total === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-4 py-3 text-sm text-muted">
          No kudos yet. Give kudos after a match to recognize your crew.
        </p>
      ) : (
        <ul aria-label="Top kudos" className="flex flex-wrap gap-2">
          {summary.byTag.slice(0, 6).map(({ tag, count }) => (
            <li
              key={tag.id}
              className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-semibold shadow-[var(--pk-shadow)]"
            >
              <span>{tag.label}</span>
              <span className="numeric rounded-full bg-raised px-2 py-0.5 text-xs font-bold text-accent">{count}</span>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} title="Kudos">
        <div className="mb-3 flex items-center justify-between text-xs font-semibold text-muted">
          <span>On-court: {summary.byCategory.skill}</span>
          <span>Community: {summary.byCategory.community}</span>
        </div>
        <Segmented<KudosFilter>
          label="Filter kudos"
          value={filter}
          onChange={setFilter}
          options={[
            ['all', 'All'],
            ['skill', 'On-court'],
            ['community', 'Community'],
          ]}
        />
        <ul className="mt-3 flex max-h-[55vh] flex-col gap-2 overflow-y-auto pr-0.5">
          {shown.map(({ tag, count }) => (
            <li key={tag.id} className="flex items-center justify-between gap-3 rounded-2xl bg-raised px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{tag.label}</p>
                <p className="text-xs text-muted">{tag.description}</p>
              </div>
              <span className="numeric rounded-full bg-surface px-2.5 py-1 text-sm font-bold text-accent">{count}</span>
            </li>
          ))}
        </ul>
      </Sheet>
    </section>
  )
}
