import { ArrowRight, CheckCircle2, Circle, Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  computeQuickStart,
  dismissQuickStart,
  isQuickStartDismissed,
  markOnboardingSeen,
  ONBOARDING_SLIDES,
  type OnboardingSlide,
} from '../domain/onboarding'
import { BrandIcon } from './Logo'

/**
 * Playyoff-inspired 3-slide athletic onboarding walkthrough (M28).
 * Features PICKLE's lime curved wave footer, custom SVG court/crew/rank art,
 * progress dots, Skip & Next controls, and crisp Dark + Light Mode styling.
 */
export function OnboardingWalkthrough({
  open,
  playerId,
  onClose,
  onStartInteractiveTour,
}: {
  open: boolean
  playerId: string
  onClose: () => void
  onStartInteractiveTour?: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [step, setStep] = useState(0)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open) {
      setStep(0)
      if (!d.open) d.showModal?.()
    } else if (d.open) {
      d.close?.()
    }
  }, [open])

  const slide = ONBOARDING_SLIDES[step] ?? ONBOARDING_SLIDES[0]!
  const isLast = step === ONBOARDING_SLIDES.length - 1

  if (!open) return null

  function finish() {
    markOnboardingSeen(playerId)
    onClose()
  }

  return (
    <dialog
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to PICKLE"
      onClose={finish}
      onClick={(e) => e.target === ref.current && finish()}
      className="m-auto max-h-[92dvh] w-[min(94vw,24rem)] max-w-none overflow-y-auto bg-transparent p-0 text-text backdrop:bg-black/75 sm:w-[26rem]"
    >
      <div className="pk-tour-card relative overflow-hidden rounded-[2rem] border border-line bg-surface shadow-[var(--pk-shadow-phone)]">
        {/* Top Brand Bar */}
        <div className="flex items-center justify-between px-6 pt-5 pb-2">
          <span className="flex items-center gap-2">
            <BrandIcon className="size-7" />
            <span className="display text-lg font-extrabold tracking-tight">PICKLE.</span>
          </span>
          <button
            type="button"
            onClick={finish}
            aria-label="Close onboarding"
            className="grid size-10 place-items-center rounded-full text-muted transition-colors hover:bg-raised hover:text-text"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        {/* Custom Athletic Vector Illustration */}
        <div className="px-6 pt-2 pb-4">
          <div className="relative mx-auto flex h-48 items-center justify-center overflow-hidden rounded-3xl border border-line/70 bg-page p-4">
            <SlideIllustration kind={slide.id} />
          </div>
        </div>

        {/* Copy + Progress Dots */}
        <div className="px-6 text-center">
          <h2 className="display text-2xl font-extrabold tracking-tight">{slide.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">{slide.body}</p>

          <div className="mt-5 flex items-center justify-center gap-2" aria-label={`Step ${step + 1} of ${ONBOARDING_SLIDES.length}`}>
            {ONBOARDING_SLIDES.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Go to step ${idx + 1}`}
                aria-current={idx === step ? 'step' : undefined}
                onClick={() => setStep(idx)}
                className={`h-2 rounded-full transition-all ${
                  idx === step ? 'w-7 bg-text' : 'w-2 bg-line hover:bg-muted'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Athletic Lime Wave Footer */}
        <div className="relative mt-6 bg-ball px-6 pt-6 pb-5 text-ink">
          <svg
            aria-hidden
            viewBox="0 0 400 28"
            preserveAspectRatio="none"
            className="pointer-events-none absolute -top-5 left-0 h-6 w-full fill-surface"
          >
            <path d="M0,0 L400,0 L400,6 Q200,32 0,6 Z" />
          </svg>
          <div className="flex items-center justify-between gap-2">
            {isLast && onStartInteractiveTour ? (
              <button
                type="button"
                onClick={() => {
                  finish()
                  window.setTimeout(() => onStartInteractiveTour(), 140)
                }}
                className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold text-ink/85 transition-colors hover:bg-ink/10 hover:text-ink"
              >
                <Sparkles className="size-4" aria-hidden />
                Live tour
              </button>
            ) : (
              <button
                type="button"
                onClick={finish}
                className="pressable inline-flex min-h-11 items-center rounded-full px-4 text-sm font-bold text-ink/75 transition-colors hover:bg-ink/10 hover:text-ink"
              >
                Skip
              </button>
            )}
            <button
              type="button"
              onClick={() => (isLast ? finish() : setStep((s) => s + 1))}
              className="pressable inline-flex min-h-11 items-center gap-2 rounded-full bg-ink px-6 text-sm font-bold text-[#f4f1e8] transition-transform active:scale-[0.98]"
            >
              {isLast ? 'Let’s play' : 'Next'}
              <ArrowRight className="size-4" aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </dialog>
  )
}

function SlideIllustration({ kind }: { kind: OnboardingSlide['id'] }) {
  if (kind === 'court') {
    return (
      <svg viewBox="0 0 240 150" className="h-full w-full max-w-[240px]" aria-hidden>
        <rect x="20" y="18" width="200" height="114" rx="18" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="2" />
        <line x1="120" y1="18" x2="120" y2="132" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2" strokeDasharray="5 4" />
        <rect x="86" y="18" width="68" height="114" fill="#cff26b" fillOpacity="0.14" />
        <circle cx="120" cy="75" r="34" fill="#cff26b" fillOpacity="0.24" />
        <circle cx="120" cy="75" r="20" fill="#cff26b" />
        <circle cx="114" cy="69" r="2.2" fill="#101310" />
        <circle cx="126" cy="69" r="2.2" fill="#101310" />
        <circle cx="120" cy="77" r="2.2" fill="#101310" />
        <circle cx="114" cy="83" r="2.2" fill="#101310" />
        <circle cx="126" cy="83" r="2.2" fill="#101310" />
        <circle cx="52" cy="48" r="14" fill="currentColor" fillOpacity="0.12" stroke="#cff26b" strokeWidth="2" />
        <circle cx="188" cy="102" r="14" fill="currentColor" fillOpacity="0.12" stroke="#38bdf8" strokeWidth="2" />
        <circle cx="182" cy="44" r="11" fill="currentColor" fillOpacity="0.12" stroke="#c084fc" strokeWidth="2" />
      </svg>
    )
  }
  if (kind === 'groups') {
    return (
      <svg viewBox="0 0 240 150" className="h-full w-full max-w-[240px]" aria-hidden>
        <circle cx="120" cy="75" r="54" fill="#cff26b" fillOpacity="0.14" stroke="#cff26b" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="4 4" />
        <line x1="78" y1="54" x2="162" y2="54" stroke="#cff26b" strokeWidth="2" strokeOpacity="0.65" />
        <line x1="78" y1="54" x2="120" y2="108" stroke="#38bdf8" strokeWidth="2" strokeOpacity="0.65" />
        <line x1="162" y1="54" x2="120" y2="108" stroke="#c084fc" strokeWidth="2" strokeOpacity="0.65" />
        <circle cx="78" cy="54" r="18" fill="#cff26b" />
        <circle cx="162" cy="54" r="18" fill="#38bdf8" />
        <circle cx="120" cy="108" r="18" fill="#c084fc" />
        <circle cx="78" cy="51" r="5" fill="#101310" />
        <path d="M68 65c2-5 18-5 20 0" fill="#101310" />
        <circle cx="162" cy="51" r="5" fill="#101310" />
        <path d="M152 65c2-5 18-5 20 0" fill="#101310" />
        <circle cx="120" cy="105" r="5" fill="#101310" />
        <path d="M110 119c2-5 18-5 20 0" fill="#101310" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 240 150" className="h-full w-full max-w-[240px]" aria-hidden>
      <rect x="34" y="20" width="172" height="110" rx="18" fill="currentColor" fillOpacity="0.06" stroke="currentColor" strokeOpacity="0.15" strokeWidth="1.5" />
      <rect x="54" y="88" width="22" height="26" rx="6" fill="currentColor" fillOpacity="0.22" />
      <rect x="88" y="72" width="22" height="42" rx="6" fill="#38bdf8" fillOpacity="0.75" />
      <rect x="122" y="56" width="22" height="58" rx="6" fill="#c084fc" fillOpacity="0.85" />
      <rect x="156" y="38" width="22" height="76" rx="6" fill="#cff26b" />
      <path d="M56 76 L99 58 L133 46 L167 28" fill="none" stroke="#facc15" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="167" cy="28" r="5.5" fill="#facc15" />
    </svg>
  )
}

/**
 * Dismissible Quick Start card on /home for first-time players:
 * Create profile -> Join or create group -> Invite friends -> Play first match.
 */
export function QuickStartCard({
  playerId,
  hasGroup,
  firstGroupId,
  maxGroupMembers,
  matchCount,
  onReplayTour,
}: {
  playerId: string
  hasGroup: boolean
  firstGroupId?: string | null
  maxGroupMembers: number
  matchCount: number
  onReplayTour: () => void
}) {
  const [dismissed, setDismissed] = useState(() => isQuickStartDismissed(playerId))
  const qs = computeQuickStart({ hasGroup, firstGroupId, maxGroupMembers, matchCount })

  if (dismissed || qs.allDone) return null
  const pct = Math.round((qs.completed / qs.total) * 100)

  return (
    <section
      aria-labelledby="quickstart-title"
      className="mt-4 rounded-[var(--radius-panel)] border border-line bg-surface p-4 shadow-[var(--pk-shadow)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-accent" aria-hidden />
            <h2 id="quickstart-title" className="text-base font-bold">Quick start</h2>
            <span className="numeric rounded-full bg-raised px-2 py-0.5 text-xs font-bold text-muted">
              {qs.completed}/{qs.total}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted">Get your crew playing in under a minute.</p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onReplayTour}
            className="inline-flex min-h-9 items-center rounded-full px-3 text-xs font-semibold text-accent hover:bg-raised"
          >
            Tour
          </button>
          <button
            type="button"
            aria-label="Dismiss quick start"
            onClick={() => {
              dismissQuickStart(playerId)
              setDismissed(true)
            }}
            className="grid size-9 place-items-center rounded-full text-muted hover:bg-raised hover:text-text"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      </div>

      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-raised">
        <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>

      <ol className="mt-3 flex flex-col gap-1.5">
        {qs.steps.map((s) => {
          const inner = (
            <div className="flex items-center gap-3">
              {s.done ? (
                <CheckCircle2 className="size-5 shrink-0 text-win" aria-hidden />
              ) : (
                <Circle className="size-5 shrink-0 text-muted" aria-hidden />
              )}
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-semibold ${s.done ? 'text-muted line-through' : ''}`}>{s.label}</p>
                {!s.done && <p className="text-xs text-muted">{s.hint}</p>}
              </div>
              {!s.done && s.to && <ArrowRight className="size-4 shrink-0 text-muted" aria-hidden />}
            </div>
          )
          return (
            <li key={s.id}>
              {!s.done && s.to ? (
                <Link
                  to={s.to}
                  className="block rounded-xl border border-line/80 bg-page/55 px-3 py-2.5 transition-colors hover:bg-raised"
                >
                  {inner}
                </Link>
              ) : (
                <div className="rounded-xl px-3 py-2">{inner}</div>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
