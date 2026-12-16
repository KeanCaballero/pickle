import { Check, Lock, Sparkles, VolumeX } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { BadgeRarity, ProfileAura } from '../domain/achievements'
import {
  emptyFxContext,
  FX_FAMILY_LABEL,
  fxProgress,
  isFxUnlocked,
  PARTICLE_FX,
  type FxUnlockContext,
  type ParticleFxId,
} from '../domain/particleFx'
import { Avatar, Button, Card } from '../ui'
import { ParticleOverlay, ParticlePreviewIcon, type FxBurst } from './ParticleOverlay'
import { Sheet } from './Sheet'

type Filter = 'all' | 'unlocked' | BadgeRarity

const RARITY_DOT: Record<BadgeRarity, string> = {
  common: 'bg-win',
  rare: 'bg-sky-400',
  epic: 'bg-purple-400',
  mythic: 'bg-amber-400',
}

const RARITY_PILL: Record<BadgeRarity, string> = {
  common: 'border-win/35 bg-win/12 text-win',
  rare: 'border-sky-400/35 bg-sky-400/12 text-sky-400',
  epic: 'border-purple-400/40 bg-purple-400/15 text-purple-400',
  mythic: 'border-amber-400/45 bg-amber-400/15 text-amber-400',
}

const RARITY_CARD_RING: Record<BadgeRarity, string> = {
  common: 'border-win/70 ring-1 ring-win/40',
  rare: 'border-sky-400/75 ring-1 ring-sky-400/40',
  epic: 'border-purple-400/80 ring-1 ring-purple-400/45',
  mythic: 'border-amber-400/85 ring-1 ring-amber-400/50',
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
 * AAA Studio Particle FX Locker (M27):
 * - Cinematic wide layout (sm:max-w-2xl) with interactive tap-to-burst Hero Stage
 * - Clean rarity & unlock filters with live counts (zero clipped pills)
 * - Tap-anywhere 2-col / 3-col live swatch cards with crisp rarity badges and zero truncation clutter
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
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if (open) setPreviewId(activeFxId ?? PARTICLE_FX[0]!.id)
  }, [open, activeFxId])

  const unlockedCount = PARTICLE_FX.filter((f) => isFxUnlocked(f, ctx)).length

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

  function selectPreview(nextId: ParticleFxId) {
    if (nextId === previewId) return
    setSwitching(true)
    setPreviewId(nextId)
    window.setTimeout(() => setSwitching(false), 160)
  }

  const filterChips: { id: Filter; label: string; dot?: string }[] = [
    { id: 'all', label: `All (${PARTICLE_FX.length})` },
    { id: 'unlocked', label: `Unlocked (${unlockedCount})` },
    { id: 'mythic', label: 'Mythic', dot: RARITY_DOT.mythic },
    { id: 'epic', label: 'Epic', dot: RARITY_DOT.epic },
    { id: 'rare', label: 'Rare', dot: RARITY_DOT.rare },
    { id: 'common', label: 'Common', dot: RARITY_DOT.common },
  ]

  return (
    <Sheet open={open} onClose={onClose} title="Particle FX" wide>
      <div className="flex flex-col gap-3.5">
        {/* Cinematic Interactive Hero Stage */}
        <div
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('button')) return
            const r = e.currentTarget.getBoundingClientRect()
            setBurst((b) => ({ x: e.clientX - r.left, y: e.clientY - r.top, seq: (b?.seq ?? 0) + 1 }))
          }}
          onPointerMove={(e) => {
            if (e.pointerType !== 'mouse') return
            const r = e.currentTarget.getBoundingClientRect()
            setPointer({ x: (e.clientX - r.left) / Math.max(1, r.width), y: (e.clientY - r.top) / Math.max(1, r.height) })
          }}
          onPointerLeave={() => setPointer(null)}
        >
          <Card
            aria-label={`Live preview: ${previewFx.name}`}
            data-preview-rarity={previewFx.rarity}
            className={`relative cursor-pointer overflow-hidden p-4 sm:p-5 transition-shadow duration-300 pk-aura-${previewFx.rarity} pk-vfx-stage`}
          >
            <ParticleOverlay
              id={previewFx.id}
              burst={burst}
              pointer={pointer}
              className={`transition-opacity duration-200 ${switching ? 'opacity-0' : 'opacity-100'}`}
            />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0c0e0c]/80 via-[#0c0e0c]/36 to-[#0c0e0c]/20"
            />

            <div className="relative z-10 flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className={`shrink-0 pk-avatar-aura-${previewFx.rarity}`}>
                  <Avatar avatar={player.avatar} size="md" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-base font-bold text-[#f4f1e8]">{player.display_name}</p>
                  <p className="numeric text-xs font-semibold text-[#f4f1e8]/72">PickleRank {player.rating}</p>
                </div>
              </div>
              <span className="shrink-0 rounded-full border border-[#f4f1e8]/20 bg-[#0c0e0c]/80 px-3 py-1 text-xs font-bold text-[#cff26b] backdrop-blur-xs">
                {previewEquipped ? 'Active on profile' : previewStatus.unlocked ? 'Unlocked' : 'Preview · Locked'}
              </span>
            </div>

            <div className="relative z-10 mt-4 flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-base font-bold text-[#f4f1e8]">{previewFx.name}</p>
                  <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold ${RARITY_PILL[previewFx.rarity]}`}>
                    <span className={`size-1.5 rounded-full ${RARITY_DOT[previewFx.rarity]}`} aria-hidden />
                    {RARITY_LABEL[previewFx.rarity]}
                  </span>
                  <span className="text-xs font-semibold text-[#f4f1e8]/65">{FX_FAMILY_LABEL[previewFx.family]}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#f4f1e8]/80">{previewFx.description}</p>
              </div>
              {previewStatus.unlocked && !previewEquipped && (
                <Button
                  variant="primary"
                  size="md"
                  icon={Sparkles}
                  onClick={(e) => {
                    e.stopPropagation()
                    onEquip(previewFx.id)
                  }}
                >
                  Equip FX
                </Button>
              )}
            </div>

            {!previewStatus.unlocked && (
              <div className="relative z-10 mt-3.5 rounded-xl border border-[#f4f1e8]/12 bg-[#0c0e0c]/65 px-3 py-2.5 backdrop-blur-xs">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-[#f4f1e8]/90">
                    <Lock className="size-3.5 text-amber-400" aria-hidden />
                    {previewStatus.requirementText}
                  </span>
                  <span className="numeric shrink-0 font-bold text-[#cff26b]">{previewStatus.progressLabel}</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#f4f1e8]/15">
                  <div
                    className="h-full rounded-full bg-[#cff26b] transition-[width] duration-300"
                    style={{ width: `${previewPct}%` }}
                  />
                </div>
              </div>
            )}
          </Card>
        </div>

        {/* Clean Wrapped Filter Bar + Turn Off Action */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="radiogroup" aria-label="Filter effects" className="flex flex-wrap gap-1.5">
            {filterChips.map(({ id, label, dot }) => {
              const active = filter === id
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setFilter(id)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition-colors ${
                    active
                      ? 'border-text bg-text text-page'
                      : 'border-line bg-page/50 text-muted hover:border-muted hover:text-text'
                  }`}
                >
                  {dot && <span className={`size-1.5 rounded-full ${dot}`} aria-hidden />}
                  {label}
                </button>
              )
            })}
          </div>
          {activeFxId && (
            <button
              type="button"
              onClick={() => onEquip('none')}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-semibold text-muted transition-colors hover:border-muted hover:text-text"
            >
              <VolumeX className="size-3.5" aria-hidden />
              Turn off FX
            </button>
          )}
        </div>

        {/* AAA Studio 2-col (phone) -> 3-col (tablet/desktop) Tap-Anywhere Gallery */}
        {shown.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">
            No effects unlocked in this tier yet. Tap All to preview any effect live.
          </p>
        ) : (
          <ul className="grid max-h-[44vh] grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-3 [scrollbar-width:thin]">
            {shown.map((fx) => {
              const status = fxProgress(fx, ctx)
              const equipped = activeFxId === fx.id
              const previewing = previewFx.id === fx.id
              return (
                <li
                  key={fx.id}
                  className={`group flex flex-col overflow-hidden rounded-2xl border bg-page/60 transition-all ${
                    equipped
                      ? 'border-accent ring-1 ring-accent/50'
                      : previewing
                        ? RARITY_CARD_RING[fx.rarity]
                        : 'border-line hover:border-muted'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectPreview(fx.id)}
                    aria-label={status.unlocked ? `Preview ${fx.name} card` : `Preview ${fx.name}`}
                    className="relative block w-full overflow-hidden bg-[#101310] text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
                  >
                    <ParticlePreviewIcon id={fx.id} />
                    <span className="pointer-events-none absolute top-1.5 right-1.5 inline-flex items-center gap-1 rounded-full bg-[#0c0e0c]/80 px-2 py-0.5 text-xs font-bold backdrop-blur-xs">
                      {equipped ? (
                        <span className="inline-flex items-center gap-1 text-[#cff26b]">
                          <Check className="size-3" aria-hidden />
                          Equipped
                        </span>
                      ) : status.unlocked ? (
                        <span className={`size-2 rounded-full ${RARITY_DOT[fx.rarity]}`} aria-hidden />
                      ) : (
                        <Lock className="size-3 text-[#f4f1e8]/75" aria-hidden />
                      )}
                    </span>
                  </button>

                  <div className="flex flex-1 flex-col justify-between gap-2 p-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold leading-snug">{fx.name}</p>
                      <div className="mt-1 flex items-center justify-between gap-1.5">
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold ${RARITY_PILL[fx.rarity]}`}>
                          {RARITY_LABEL[fx.rarity]}
                        </span>
                        <span className="numeric truncate text-xs font-medium text-muted">
                          {status.progressLabel}
                        </span>
                      </div>
                    </div>

                    {status.unlocked && !equipped && (
                      <button
                        type="button"
                        onClick={() => {
                          selectPreview(fx.id)
                          onEquip(fx.id)
                        }}
                        aria-label={`Equip ${fx.name}`}
                        className="inline-flex min-h-9 w-full items-center justify-center rounded-xl bg-raised px-3 text-xs font-bold text-text transition-colors hover:bg-text hover:text-page active:scale-[0.98]"
                      >
                        Equip
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Sheet>
  )
}
