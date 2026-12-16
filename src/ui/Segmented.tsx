import { useRef, type KeyboardEvent } from 'react'

/** A small set of exclusive choices (radio group). ←/→ move and select. */
export function Segmented<T extends string | number>({ label, value, options, onChange, className = '' }: {
  label: string
  value: T
  options: [T, string][]
  onChange: (v: T) => void
  className?: string
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  function onKey(e: KeyboardEvent, i: number) {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const n = (i + step + options.length) % options.length
    onChange(options[n]![0])
    refs.current[n]?.focus()
  }
  const activeIdx = Math.max(0, options.findIndex(([v]) => v === value))
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`relative grid rounded-full bg-raised p-1 ${className}`}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-1 left-1 rounded-full bg-surface shadow-[var(--pk-shadow)] transition-transform duration-200 ease-[var(--ease-spring)]"
        style={{
          width: `calc((100% - 0.5rem) / ${options.length})`,
          transform: `translateX(${activeIdx * 100}%)`,
        }}
      />
      {options.map(([v, text], i) => {
        const on = v === value
        return (
          <button
            key={String(v)}
            ref={(el) => { refs.current[i] = el }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(v)}
            onKeyDown={(e) => onKey(e, i)}
            className={`pk-tab relative z-10 min-h-11 truncate rounded-full px-3 text-[0.9375rem] font-semibold ${on ? 'text-text' : 'text-muted hover:text-text'}`}
          >
            {text}
          </button>
        )
      })}
    </div>
  )
}

/** Section tabs: scroll sideways when they don't fit, never clip a label. */
export function Tabs({ label, tabs, value, onChange, idPrefix = 'tab' }: {
  label: string
  tabs: { id: string; label: string }[]
  value: string
  onChange: (id: string) => void
  idPrefix?: string
}) {
  return (
    <div role="tablist" aria-label={label} className="-mx-5 flex gap-1 overflow-x-auto px-5 [scrollbar-width:none]">
      {tabs.map((t) => {
        const on = t.id === value
        return (
          <button
            key={t.id}
            id={`${idPrefix}-${t.id}`}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls={`${idPrefix}-panel-${t.id}`}
            onClick={() => onChange(t.id)}
            className={`pk-tab min-h-11 shrink-0 rounded-full px-4 text-[0.9375rem] font-semibold whitespace-nowrap ${on ? 'bg-text text-page' : 'text-muted hover:bg-raised hover:text-text'}`}
          >
            {t.label}
          </button>
        )
      })}
    </div>
  )
}
