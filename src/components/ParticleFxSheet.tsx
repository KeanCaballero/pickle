import { Eye, Lock, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { BadgeRarity, ProfileAura } from '../domain/achievements'
import {
  emptyFxContext,
  fxProgress,
  isFxUnlocked,
  PARTICLE_FX,
  type FxUnlockContext,
  type ParticleFxId,
} from '../domain/particleFx'
import { Avatar, Button, Card, Tabs } from '../ui'
import { ParticleOverlay, ParticlePreviewIcon } from './ParticleOverlay'
import { Sheet } from './Sheet'

type Filter = 'all' | 'unlocked' | 'mythic' | 'epic' | 'rare' | 'common'

const RARITY_LABEL: Record<BadgeRarity, string> = {
  common: 'Common',
  rare: 'Rare',
  epic: 'Epic',
  mythic: 'Mythic',
}

const RARITY_BORDER: Record<BadgeRarity, string> = {
  common: 'border-win/45',
  rare: 'border-sky-400/55',
  epic: 'border-purple-400/65',
  mythic: 'border-amber-400/75',
}

const RARITY_BAR: Record<BadgeRarity, string> = {
  common: 'bg-win',
  rare: 'bg-sky-400',
  epic: 'bg-purple-400',
  mythic: 'bg-amber-400',
}

interface PreviewPlayer {
  display_name: string
  avatar: string
  rating: number
}

interface Props {
  open: boolean
  onClose: () => void
  aura: ProfileAura
  ctx?: FxUnlockContext
  previewPlayer?: PreviewPlayer
  activeFxId: ParticleFxId | null
  onEquip: (id: ParticleFxId | 'none') => void
}

/** Particle Effects Gallery sheet (M18 + M19): live preview, progress tracking, filter, and equip. */
export function ParticleFxSheet({
  open,
  onClose,
  aura,
  ctx: rawCtx,
  previewPlayer,
  activeFxId,
  onEquip,
}: Props) {
  const ctx = rawCtx ?? emptyFxContext(aura)
  const [filter, setFilter] = useState<Filter>('all')
  const [previewId, setPreviewId] = useState<ParticleFxId>(activeFxId ?? PARTICLE_FX[0]!.id)

  useEffect(() => {
    if (open) setPreviewId(activeFxId ?? PARTICLE_FX[0]!.id)
  }, [open, activeFxId])

  const shown = PARTICLE_FX.filter((f) => {
    if (filter === 'all') return true
    if (filter === 'unlocked') return isFxUnlocked(f, ctx)
    return f.rarity === filter
  })

  const previewFx = PARTICLE_FX.find((f) => f.id === previewId) ?? PARTICLE_FX[0]!
  const previewStatus = fxProgress(previewFx, ctx)
  const previewEquipped = activeFxId === previewFx.id
  const previewPct = Math.min(100, Math.round((previewStatus.current / Math.max(1, previewStatus.goal)) * 100))
  const player = previewPlayer ?? { display_name: 'Player', avatar: '🥒', rating: 1000 }

  return (
    <Sheet open={open} onClose={onClose} title="Particle FX">
      <div className="flex flex-col gap-3">
        <Card
          aria-label={`Live preview: ${previewFx.name}`}
          className={`relative overflow-hidden p-3.5 pk-aura-${previewFx.rarity}`}
        >
          <ParticleOverlay id={previewFx.id} />
          <div className="relative z-10 flex items-center gap-3">
            <span className={`shrink-0 pk-avatar-aura-${previewFx.rarity}`}>
              <Avatar avatar={player.avatar} size="md" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <p className="truncate font-bold">{player.display_name}</p>
                <span className="inline-flex items-center gap-1 rounded-full border border-line bg-raised/90 px-2.5 py-0.5 text-xs font-semibold text-accent">
                  {previewEquipped ? 'Active on profile' : previewStatus.unlocked ? 'Unlocked' : 'Preview · Locked'}
                </span>
              </div>
              <p className="numeric text-xs font-semibold text-muted">PickleRank {player.rating}</p>
            </div>
          </div>

          <div className="relative z-10 mt-3 rounded-xl bg-page/75 p-2.5 backdrop-blur-xs">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold">{previewFx.name}</p>
              <span className="text-xs font-semibold text-muted">{RARITY_LABEL[previewFx.rarity]}</span>
            </div>
            <p className="mt-0.5 text-xs text-muted">{previewFx.description}</p>
            <div className="mt-2 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-raised">
                <div className={`h-full rounded-full ${RARITY_BAR[previewFx.rarity]}`} style={{ width: `${previewPct}%` }} />
              </div>
              <span className="numeric shrink-0 text-xs font-semibold text-muted">{previewStatus.progressLabel}</span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-muted">{previewStatus.requirementText}</p>
              {previewStatus.unlocked && !previewEquipped && (
                <Button size="md" icon={Sparkles} onClick={() => onEquip(previewFx.id)}>
                  Equip
                </Button>
              )}
            </div>
          </div>
        </Card>

        <Tabs
          label="Filter effects"
          idPrefix="fx-filter"
          value={filter}
          onChange={(next) => setFilter(next as Filter)}
          tabs={[
            { id: 'all', label: 'All' },
            { id: 'unlocked', label: 'Unlocked' },
            { id: 'mythic', label: 'Mythic' },
            { id: 'epic', label: 'Epic' },
            { id: 'rare', label: 'Rare' },
            { id: 'common', label: 'Common' },
          ]}
        />

        {shown.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line p-5 text-center text-sm text-muted">
            No effects unlocked in this category yet. Tap All to preview any effect live.
          </p>
        ) : (
          <ul className="grid max-h-[42vh] grid-cols-2 gap-2.5 overflow-y-auto pr-0.5">
            {shown.map((fx) => {
              const status = fxProgress(fx, ctx)
              const equipped = activeFxId === fx.id
              const previewing = previewFx.id === fx.id
              const pct = Math.min(100, Math.round((status.current / Math.max(1, status.goal)) * 100))
              return (
                <li
                  key={fx.id}
                  className={`flex flex-col justify-between rounded-2xl border bg-surface p-3 ${
                    equipped
                      ? `${RARITY_BORDER[fx.rarity]} ring-2 ring-accent/60`
                      : previewing
                        ? `${RARITY_BORDER[fx.rarity]} ring-1 ring-text/30`
                        : status.unlocked
                          ? RARITY_BORDER[fx.rarity]
                          : 'border-line'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setPreviewId(fx.id)}
                    aria-label={`Preview ${fx.name} card`}
                    className="grid w-full place-items-center rounded-xl bg-raised/70 py-2.5 hover:bg-raised"
                  >
                    <ParticlePreviewIcon id={fx.id} />
                  </button>
                  <div className="mt-2">
                    <div className="flex items-center justify-between gap-1">
                      <p className="truncate text-sm font-bold">{fx.name}</p>
                      {!status.unlocked && <Lock className="size-3.5 shrink-0 text-muted" aria-hidden />}
                    </div>
                    <p className="text-xs font-semibold text-muted">{RARITY_LABEL[fx.rarity]} · {status.progressLabel}</p>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-raised">
                      <div className={`h-full rounded-full ${RARITY_BAR[fx.rarity]}`} style={{ width: `${pct}%` }} />
                    </div>
                    <div className="mt-2.5 flex items-center justify-end gap-1 text-xs font-semibold">
                      {!status.unlocked ? (
                        <button
                          type="button"
                          onClick={() => setPreviewId(fx.id)}
                          aria-label={`Preview ${fx.name}`}
                          className="inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-full bg-raised px-3 text-xs font-bold text-text hover:brightness-110"
                        >
                          <Eye className="size-3.5" aria-hidden />
                          Preview
                        </button>
                      ) : equipped ? (
                        <span className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-ball/15 px-3 text-xs font-bold text-accent">
                          Equipped
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewId(fx.id)
                            onEquip(fx.id)
                          }}
                          aria-label={`Equip ${fx.name}`}
                          className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-raised px-3 text-xs font-bold text-text hover:brightness-110"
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
        )}

        {activeFxId && (
          <Button variant="quiet" className="w-full" onClick={() => onEquip('none')}>
            Turn off FX
          </Button>
        )}
      </div>
    </Sheet>
  )
}
