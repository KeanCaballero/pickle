import { Share2, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { usePlayerGames } from '../app/analyticsHooks'
import { useEquippedFx } from '../app/particleFx'
import { achievements, profileAura, type AchievementMatch, type Badge, type BadgeRarity } from '../domain/achievements'
import { PARTICLE_FX } from '../domain/particleFx'
import { buildAchievementCard, type ShareCardPayload } from '../domain/shareCard'
import type { TeamId } from '../domain/types'
import type { HistoryItem } from '../sync/overall'
import { Button, IconButton, Segmented } from '../ui'
import { BadgeEmblem } from './BadgeEmblem'
import { ShareCardSheet } from './ShareCardSheet'
import { Sheet } from './Sheet'

const TILES = 4
type BadgeTab = 'all' | 'progress' | 'unlocked' | 'mythic'

export const toAchievementMatch = (it: HistoryItem): AchievementMatch => ({
  id: it.match.id,
  finished_at: it.match.finished_at ?? '',
  winner: it.match.winner as TeamId | null,
  score_a: it.match.score_a,
  score_b: it.match.score_b,
  teams: {
    A: it.roster.filter((r) => r.team === 'A').map((r) => r.player_id),
    B: it.roster.filter((r) => r.team === 'B').map((r) => r.player_id),
  },
})

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

const RARITY_LABEL: Record<BadgeRarity, string> = {
  common: 'Common',
  rare: 'Rare',
  epic: 'Epic',
  mythic: 'Mythic',
}

const FX_NAME = new Map<string, string>(PARTICLE_FX.map((f) => [f.id, f.name]))

const RARITY_RING: Record<BadgeRarity, string> = {
  common: 'border-win/55 bg-gradient-to-b from-win/10 via-surface to-surface shadow-[0_6px_18px_-10px_rgba(34,197,94,0.35)]',
  rare: 'border-sky-400/60 bg-gradient-to-b from-sky-400/12 via-surface to-surface shadow-[0_6px_18px_-10px_rgba(56,189,248,0.4)]',
  epic: 'border-purple-400/65 bg-gradient-to-b from-purple-400/14 via-surface to-surface shadow-[0_6px_20px_-8px_rgba(168,85,247,0.45)]',
  mythic: 'border-amber-400/75 bg-gradient-to-b from-amber-400/16 via-surface to-surface shadow-[0_6px_24px_-6px_rgba(250,204,21,0.48)]',
}

const RARITY_PILL: Record<BadgeRarity, string> = {
  common: 'bg-win/15 text-win',
  rare: 'bg-sky-400/15 text-sky-300',
  epic: 'bg-purple-400/15 text-purple-300',
  mythic: 'bg-amber-400/20 text-amber-300',
}

const RARITY_BAR: Record<BadgeRarity, string> = {
  common: 'bg-win',
  rare: 'bg-sky-400',
  epic: 'bg-purple-400',
  mythic: 'bg-amber-400',
}

/** Achievements (M11 + real collectible emblems & rarity): earned badges, newest first, and "See all" with progress. */
export function Achievements({ playerId, playerName }: { playerId: string; playerName?: string }) {
  const data = usePlayerGames(playerId)
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<BadgeTab>('all')
  const [shareCard, setShareCard] = useState<ShareCardPayload | null>(null)
  const [burstBadge, setBurstBadge] = useState<{ id: string; note: string; seq: number } | null>(null)
  const badges = achievements((data?.items ?? []).map(toAchievementMatch), playerId)
  const aura = profileAura(badges)
  const { activeFx } = useEquippedFx(playerId, aura)
  if (!data) return null
  const who = playerName ?? data.items.flatMap((it) => it.roster).find((r) => r.player_id === playerId)?.display_name ?? 'Player'
  const earned = badges.filter((b) => b.earnedAt).sort((a, b) => b.earnedAt!.localeCompare(a.earnedAt!))
  const shown = earned.length ? earned.slice(0, TILES) : badges.slice(0, TILES)

  const filtered = badges.filter((b) => {
    if (tab === 'unlocked') return !!b.earnedAt
    if (tab === 'progress') return !b.earnedAt
    if (tab === 'mythic') return b.rarity === 'mythic'
    return true
  })

  return (
    <section className="mt-6" aria-labelledby="achievements-title">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id="achievements-title" className="text-[0.9375rem] font-semibold">Achievements</h2>
        <span className="flex-1 text-[0.9375rem] text-muted">{earned.length} of {badges.length}</span>
        <Button variant="quiet" size="md" onClick={() => setOpen(true)}>See all</Button>
      </div>
      <ul aria-label="Badges" className="grid grid-cols-4 gap-2">
        {shown.map((b) => (
          <Tile
            key={b.id}
            badge={b}
            bursting={burstBadge?.id === b.id ? burstBadge.seq : 0}
            onCelebrate={() => {
              if (!b.earnedAt) return
              setBurstBadge((cur) => ({
                id: b.id,
                note: `${b.title} · Earned ${day(b.earnedAt!)}`,
                seq: (cur?.seq ?? 0) + 1,
              }))
            }}
          />
        ))}
      </ul>
      {burstBadge && (
        <p role="status" className="mt-2 text-xs font-semibold text-accent">
          {burstBadge.note}
        </p>
      )}
      {!data.complete && <p className="mt-2 text-[0.8125rem] text-muted">Some games aren’t loaded yet. Connect to see every badge.</p>}

      <Sheet open={open} onClose={() => setOpen(false)} title="Achievements">
        <div className="mb-3 rounded-2xl border border-line/70 bg-surface/90 p-3">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>Level {aura.level} · {earned.length} / {badges.length} unlocked</span>
            <span className="numeric text-accent">{aura.xp.toLocaleString()} XP</span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-raised">
            <div
              className="h-full w-full origin-left rounded-full bg-ball transition-transform duration-300"
              style={{ transform: `scaleX(${(aura.xp % 250) / 250})` }}
            />
          </div>
        </div>
        <Segmented<BadgeTab>
          label="Filter badges"
          value={tab}
          onChange={setTab}
          options={[
            ['all', 'All'],
            ['progress', 'In progress'],
            ['unlocked', 'Unlocked'],
            ['mythic', 'Mythic'],
          ]}
        />
        <ul className="mt-3 flex max-h-[60vh] flex-col gap-2 overflow-y-auto pr-0.5">
          {filtered.map((b) => {
            const pct = Math.min(100, Math.round((b.progress / b.goal) * 100))
            const rewardFxName = b.unlocksFxId ? FX_NAME.get(b.unlocksFxId) : undefined
            return (
              <li
                key={b.id}
                className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 transition-colors ${
                  b.earnedAt ? RARITY_RING[b.rarity] : 'border-line bg-surface'
                }`}
              >
                <BadgeEmblem id={b.id} earned={!!b.earnedAt} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate font-semibold">{b.title}</p>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${b.earnedAt ? RARITY_PILL[b.rarity] : 'bg-raised text-muted'}`}>
                      {RARITY_LABEL[b.rarity]}
                    </span>
                    <span className="numeric text-xs font-semibold text-muted">+{b.xp} XP</span>
                  </div>
                  <p className="text-[0.8125rem] text-muted">{b.description}</p>
                  {rewardFxName && (
                    <p className="mt-1 inline-flex items-center gap-1 rounded-full border border-accent/40 bg-raised/90 px-2 py-0.5 text-xs font-semibold text-accent">
                      <Sparkles className="size-3.5 shrink-0" aria-hidden />
                      {b.earnedAt ? `VFX unlocked: ${rewardFxName}` : `Unlocks VFX: ${rewardFxName}`}
                    </p>
                  )}
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-raised">
                      <div className={`h-full rounded-full ${RARITY_BAR[b.rarity]}`} style={{ width: `${pct}%` }} />
                    </div>
                    <span className="numeric shrink-0 text-xs font-semibold text-muted">
                      {b.earnedAt ? `Earned ${day(b.earnedAt)}` : `${b.progress}/${b.goal}`}
                    </span>
                  </div>
                </div>
                {b.earnedAt && (
                  <IconButton
                    icon={Share2}
                    label={`Share ${b.title} badge`}
                    onClick={() =>
                      setShareCard(
                        buildAchievementCard({
                          playerName: who,
                          title: b.title,
                          description: b.description,
                          earnedAt: b.earnedAt,
                          auraTier: aura.tier !== 'none' ? aura.tier : undefined,
                          fxId: activeFx?.id,
                        }),
                      )
                    }
                  />
                )}
              </li>
            )
          })}
        </ul>
      </Sheet>
      <ShareCardSheet card={shareCard} onClose={() => setShareCard(null)} />
    </section>
  )
}

function Tile({ badge: b, bursting, onCelebrate }: { badge: Badge; bursting: number; onCelebrate: () => void }) {
  return (
    <li className="relative">
      <button
        type="button"
        onClick={onCelebrate}
        className={`relative flex aspect-square w-full flex-col items-center justify-center gap-1 overflow-hidden rounded-[1.375rem] border p-1.5 text-center text-[0.75rem] leading-tight font-semibold transition-transform active:scale-95 ${
          b.earnedAt ? `${RARITY_RING[b.rarity]} cursor-pointer` : 'border-dashed border-line text-muted'
        }`}
      >
        {bursting > 0 && (
          <span
            key={bursting}
            aria-hidden="true"
            className="pk-badge-burst pointer-events-none absolute inset-1 rounded-2xl border-2 border-accent"
          />
        )}
        <BadgeEmblem id={b.id} earned={!!b.earnedAt} size="sm" />
        <span className="line-clamp-2">{b.title}</span>
        {!b.earnedAt && <span className="sr-only">, not earned yet</span>}
      </button>
    </li>
  )
}
