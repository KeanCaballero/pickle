import { Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useKudos } from '../app/kudos'
import type { PlayerRow } from '../db/schema'
import {
  KUDOS_TAGS,
  MAX_KUDOS_PER_PLAYER,
  type KudosCategory,
  type KudosTagId,
} from '../domain/kudos'
import { Avatar, Button, Segmented } from '../ui'
import { Sheet } from './Sheet'

interface Props {
  open: boolean
  onClose: () => void
  matchId: string
  fromId: string
  recipientIds: string[]
  players: Map<string, PlayerRow>
}

/** Reclub-style post-game Kudos picker: tag up to 3 skills or mindset badges per player. */
export function KudosSheet({ open, onClose, matchId, fromId, recipientIds, players }: Props) {
  const { givenFor, giveKudos } = useKudos()
  const existing = givenFor(matchId, fromId)
  const [who, setWho] = useState(recipientIds[0] ?? '')
  const [cat, setCat] = useState<KudosCategory>('skill')
  const [savedNotice, setSavedNotice] = useState(false)

  useEffect(() => {
    if (open && recipientIds.length > 0 && !recipientIds.includes(who)) {
      setWho(recipientIds[0]!)
    }
    setSavedNotice(false)
  }, [open, recipientIds, who])

  if (recipientIds.length === 0) return null

  const selected = existing[who] ?? []
  const tags = KUDOS_TAGS.filter((t) => t.category === cat)

  function toggle(tagId: KudosTagId) {
    if (!who) return
    const next = selected.includes(tagId)
      ? selected.filter((t) => t !== tagId)
      : selected.length < MAX_KUDOS_PER_PLAYER
        ? [...selected, tagId]
        : [...selected.slice(1), tagId]
    giveKudos(matchId, fromId, who, next)
    setSavedNotice(true)
  }

  return (
    <Sheet open={open} onClose={onClose} title="Give kudos">
      <div className="flex flex-col gap-3">
        <div role="tablist" aria-label="Players in this match" className="flex flex-wrap gap-2">
          {recipientIds.map((pid) => {
            const p = players.get(pid)
            const count = existing[pid]?.length ?? 0
            const active = who === pid
            return (
              <button
                key={pid}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setWho(pid)
                  setSavedNotice(false)
                }}
                className={`pressable flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm font-semibold ${
                  active ? 'border-accent bg-ball text-ink' : 'border-line bg-surface text-text hover:bg-raised'
                }`}
              >
                <Avatar avatar={p?.avatar ?? '?'} size="sm" />
                <span>{p?.display_name ?? 'Player'}</span>
                {count > 0 && <span className="numeric text-xs font-bold">({count})</span>}
              </button>
            )
          })}
        </div>

        <p className="text-xs font-semibold text-muted">
          Pick up to {MAX_KUDOS_PER_PLAYER} for {players.get(who)?.display_name ?? 'player'} ({selected.length}/{MAX_KUDOS_PER_PLAYER})
        </p>

        <Segmented<KudosCategory>
          label="Kudos category"
          value={cat}
          onChange={setCat}
          options={[
            ['skill', 'On-court skills'],
            ['community', 'Community'],
          ]}
        />

        <ul className="flex max-h-[42vh] flex-col gap-2 overflow-y-auto pr-0.5">
          {tags.map((t) => {
            const picked = selected.includes(t.id)
            return (
              <li key={t.id}>
                <button
                  type="button"
                  aria-pressed={picked}
                  onClick={() => toggle(t.id)}
                  className={`pressable flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                    picked ? 'pk-confirm-pulse border-accent bg-ball text-ink' : 'border-line bg-surface text-text hover:bg-raised'
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{t.label}</span>
                    <span className={`block text-xs ${picked ? 'text-ink/80' : 'text-muted'}`}>{t.description}</span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold">
                    {picked && <Check className="pk-check-pop size-3.5" strokeWidth={3} aria-hidden />}
                    {picked ? 'Picked' : 'Give'}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>

        {savedNotice && <p role="status" className="pk-text-swap text-center text-xs font-semibold text-accent">Kudos saved to their profile.</p>}
        <Button className="w-full" onClick={onClose}>Done</Button>
      </div>
    </Sheet>
  )
}
