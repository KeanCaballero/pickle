import { useState } from 'react'
import type { BadgeRarity, ProfileAura } from '../domain/achievements'
import { isFxUnlocked, PARTICLE_FX, type ParticleFxId } from '../domain/particleFx'
import { Button, Segmented } from '../ui'
import { ParticlePreviewIcon } from './ParticleOverlay'
import { Sheet } from './Sheet'

type Filter = 'all' | 'mythic' | 'epic' | 'rare'

const RARITY_BORDER: Record<BadgeRarity, string> = {
  common: 'border-win/45',
  rare: 'border-sky-400/55',
  epic: 'border-purple-400/65',
  mythic: 'border-amber-400/75',
}

interface Props {
  open: boolean
  onClose: () => void
  aura: ProfileAura
  activeFxId: ParticleFxId | null
  onEquip: (id: ParticleFxId | 'none') => void
}

/** Particle Effects Gallery sheet (M18): preview, filter, and equip profile visual FX. */
export function ParticleFxSheet({ open, onClose, aura, activeFxId, onEquip }: Props) {
  const [filter, setFilter] = useState<Filter>('all')

  const shown = PARTICLE_FX.filter((f) => filter === 'all' || f.rarity === filter)

  return (
    <Sheet open={open} onClose={onClose} title="Particle FX">
      <div className="flex flex-col gap-3">
        <Segmented<Filter>
          label="Filter effects"
          value={filter}
          onChange={setFilter}
          options={[
            ['all', 'All'],
            ['mythic', 'Mythic'],
            ['epic', 'Epic'],
            ['rare', 'Rare'],
          ]}
        />
        <ul className="grid grid-cols-2 gap-2.5">
          {shown.map((fx) => {
            const unlocked = isFxUnlocked(fx, aura)
            const equipped = activeFxId === fx.id
            return (
              <li
                key={fx.id}
                className={`flex flex-col justify-between rounded-2xl border bg-surface p-3 ${
                  equipped ? `${RARITY_BORDER[fx.rarity]} ring-1 ring-accent/50` : unlocked ? RARITY_BORDER[fx.rarity] : 'border-line opacity-70'
                }`}
              >
                <div className="grid place-items-center rounded-xl bg-raised/70 py-3">
                  <ParticlePreviewIcon id={fx.id} />
                </div>
                <div className="mt-2.5">
                  <p className="truncate text-sm font-bold">{fx.name}</p>
                  <div className="mt-1 flex items-center justify-between gap-1 text-xs font-semibold">
                    <span className="text-muted">Lvl {fx.minLevel}</span>
                    {!unlocked ? (
                      <span className="text-muted">Locked</span>
                    ) : equipped ? (
                      <span className="text-accent">Equipped</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onEquip(fx.id)}
                        className="min-h-8 rounded-full bg-raised px-2.5 text-xs font-bold text-text hover:brightness-110"
                      >
                        Equip
                      </button>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
        {activeFxId && (
          <Button variant="quiet" className="w-full" onClick={() => onEquip('none')}>
            Turn off FX
          </Button>
        )}
      </div>
    </Sheet>
  )
}
