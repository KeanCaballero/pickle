import { Eye, Lock } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { BadgeRarity, ProfileAura } from '../domain/achievements'
import {
  emptyFxContext,
  FX_FAMILY_LABEL,
  fxProgress,
  isFxUnlocked,
  PARTICLE_FX,
  type FxFamily,
  type FxUnlockContext,
  type ParticleFxId,
} from '../domain/particleFx'
import { Avatar, Button, Card } from '../ui'
import { ParticleOverlay, ParticlePreviewIcon, type FxBurst } from './ParticleOverlay'
import { Sheet } from './Sheet'

type Filter = 'all' | 'unlocked' | FxFamily

const FILTER_OPTIONS: [Filter, string][] = [
  ['all', 'All'],
  ['unlocked', 'Unlocked'],
  ['court', 'Court'],
  ['champion', 'Champion'],
  ['prestige', 'Prestige'],
  ['motion', 'Motion'],
]

const RARITY_DOT: Record<BadgeRarity, string> = {
  common: 'bg-win',
  rare: 'bg-sky-400',
  epic: 'bg-purple-400',
  mythic: 'bg-amber-400',
}

const RARITY_LABEL: Record<BadgeRarity, string> = {
  common: 'Common',
  rare: 'Rare',
  epic: 'Epic',
  mythic: 'Mythic',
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

/**
 * Pro Locker Visual FX Sheet (M22):
 * - Unobstructed 60fps Canvas preview banner with smooth FX transitions & tap bursts
 * - Cosmetic Family filters (Court, Champion, Prestige, Motion)
 * - Clean flat 2-column grid with live mini-canvas swatches and 7px rarity dots
 */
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
  const [switching, setSwitching] = useState(false)
  const [burst, setBurst] = useState<FxBurst | null>(null)

  useEffect(() => {
    if (open) setPreviewId(activeFxId ?? PARTICLE_FX[0]!.id)
  }, [open, activeFxId])

  const shown = PARTICLE_FX.filter((f) => {
    if (filter === 'all') return true
    if (filter === 'unlocked') return isFxUnlocked(f, ctx)
    return f.family === filter
  })

  const previewFx = PARTICLE_FX.find((f) => f.id === previewId) ?? PARTICLE_FX[0]!
  const previewStatus = fxProgress(previewFx, ctx)
  const previewEquipped = activeFxId === previewFx.id
  const previewPct = Math.min(100, Math.round((previewStatus.current / Math.max(1, previewStatus.goal)) * 100))
  const player = previewPlayer ?? { display_name: 'Player', avatar: 'P', rating: 1000 }

  function selectPreview(nextId: ParticleFxId) {
    if (nextId === previewId) return
    setSwitching(true)
    setPreviewId(nextId)
    window.setTimeout(() => setSwitching(false), 180)
  }

  return (
    <Sheet open={open} onClose={onClose} title="Particle FX">
      <div className="flex flex-col gap-3">
        {/* Unobstructed 60fps Live Preview Stage */}
        <div
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            setBurst((b) => ({ x: e.clientX - r.left, y: e.clientY - r.top, seq: (b?.seq ?? 0) + 1 }))
          }}
        >
        <Card
          aria-label={`Live preview: ${previewFx.name}`}
          data-preview-rarity={previewFx.rarity}
          className={`relative cursor-pointer overflow-hidden p-4 transition-shadow duration-300 pk-aura-${previewFx.rarity} pk-vfx-stage`}
        >
          <ParticleOverlay
            id={previewFx.id}
            burst={burst}
            className={`transition-opacity duration-200 ${switching ? 'opacity-0' : 'opacity-100'}`}
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-stage-deep/70 via-stage-deep/28 to-transparent"
          />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3">
              <span className={`shrink-0 pk-avatar-aura-${previewFx.rarity}`}>
                <Avatar avatar={player.avatar} size="md" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-bold text-stage-text">{player.display_name}</p>
                <p className="numeric text-xs font-semibold text-stage-text/70">PickleRank {player.rating}</p>
              </div>
            </div>
            <span className="shrink-0 rounded-full border border-stage-text/20 bg-stage-deep/75 px-2.5 py-0.5 text-xs font-bold text-stage-accent backdrop-blur-xs">
              {previewEquipped ? 'Active on profile' : previewStatus.unlocked ? 'Unlocked' : 'Preview · Locked'}
            </span>
          </div>

          <div className="relative z-10 mt-4 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className={`size-2 shrink-0 rounded-full ${RARITY_DOT[previewFx.rarity]}`} aria-hidden />
                <p className="truncate text-sm font-bold text-stage-text">{previewFx.name}</p>
                <span className="text-xs font-semibold text-stage-text/70">
                  {FX_FAMILY_LABEL[previewFx.family]} · {RARITY_LABEL[previewFx.rarity]}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-stage-text/75">{previewFx.description}</p>
            </div>
            {previewStatus.unlocked && !previewEquipped && (
              <Button
                size="md"
                onClick={(e) => {
                  e.stopPropagation()
                  onEquip(previewFx.id)
                }}
              >
                Equip
              </Button>
            )}
          </div>

          {!previewStatus.unlocked && (
            <div className="relative z-10 mt-3">
              <div className="flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stage-text/15">
                  <div
                    className="h-full w-full origin-left rounded-full bg-ball transition-transform duration-300"
                    style={{ transform: `scaleX(${previewPct / 100})` }}
                  />
                </div>
                <span className="numeric shrink-0 text-xs font-semibold text-stage-text/75">{previewStatus.progressLabel}</span>
              </div>
              <p className="mt-1 text-xs font-medium text-stage-text/75">{previewStatus.requirementText}</p>
            </div>
          )}
        </Card>
        </div>

        {/* Scrollable Cosmetic Family Filter Strip (never clipped on 390px) */}
        <div role="radiogroup" aria-label="Filter effects" className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
          {FILTER_OPTIONS.map(([val, label]) => {
            const active = filter === val
            return (
              <button
                key={val}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setFilter(val)}
                className={`min-h-9 shrink-0 rounded-full border px-3.5 text-xs font-bold transition-colors ${
                  active
                    ? 'border-text bg-text text-page'
                    : 'border-line bg-transparent text-muted hover:text-text'
                }`}
              >
                {label}
              </button>
            )
          })}
        </div>

        {/* Pro Locker 2-Column Live Swatch Grid */}
        {shown.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line p-5 text-center text-sm text-muted">
            No effects unlocked in this family yet. Tap All to preview any effect live.
          </p>
        ) : (
          <ul className="grid max-h-[42vh] grid-cols-2 gap-2.5 overflow-y-auto pr-0.5">
            {shown.map((fx) => {
              const status = fxProgress(fx, ctx)
              const equipped = activeFxId === fx.id
              const previewing = previewFx.id === fx.id
              return (
                <li
                  key={fx.id}
                  className={`flex flex-col justify-between rounded-2xl border bg-surface p-2.5 transition-colors ${
                    equipped
                      ? 'border-accent'
                      : previewing
                        ? 'border-muted'
                        : 'border-line'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectPreview(fx.id)}
                    aria-label={`Preview ${fx.name} card`}
                    className="block w-full overflow-hidden rounded-xl border border-line/70 text-left"
                  >
                    <ParticlePreviewIcon id={fx.id} />
                  </button>

                  <div className="mt-2">
                    <div className="flex items-center justify-between gap-1.5">
                      <p className="truncate text-sm font-bold">{fx.name}</p>
                      <span className="flex shrink-0 items-center gap-1">
                        {!status.unlocked && <Lock className="size-3 text-muted" aria-hidden />}
                        <span className={`size-2 rounded-full ${RARITY_DOT[fx.rarity]}`} aria-hidden />
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs font-medium text-muted">
                      {FX_FAMILY_LABEL[fx.family]} · {status.progressLabel}
                    </p>

                    <div className="mt-2">
                      {!status.unlocked ? (
                        <button
                          type="button"
                          onClick={() => selectPreview(fx.id)}
                          aria-label={`Preview ${fx.name}`}
                          className="inline-flex min-h-10 w-full items-center justify-center gap-1 rounded-full bg-raised px-3 text-xs font-bold text-text transition-transform active:scale-[0.98]"
                        >
                          <Eye className="size-3.5" aria-hidden />
                          Preview
                        </button>
                      ) : equipped ? (
                        <span className="inline-flex min-h-10 w-full items-center justify-center rounded-full bg-ball/15 px-3 text-xs font-bold text-accent">
                          Equipped
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            selectPreview(fx.id)
                            onEquip(fx.id)
                          }}
                          aria-label={`Equip ${fx.name}`}
                          className="inline-flex min-h-10 w-full items-center justify-center rounded-full bg-raised px-3 text-xs font-bold text-text transition-transform active:scale-[0.98]"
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
