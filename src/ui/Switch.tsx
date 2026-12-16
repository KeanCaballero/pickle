import { useId } from 'react'

/** An on/off setting: the whole row is the control, 44px+ tall, label always visible. */
export function Switch({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (on: boolean) => void; hint?: string }) {
  const id = useId()
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={`${id}-label`}
      aria-describedby={hint ? `${id}-hint` : undefined}
      onClick={() => onChange(!checked)}
      className="group pressable flex min-h-11 w-full items-center justify-between gap-4 rounded-2xl bg-surface px-4 py-3 text-left hover:bg-raised/60"
    >
      <span className="flex min-w-0 flex-col">
        <span id={`${id}-label`} className="font-semibold">{label}</span>
        {hint && <span id={`${id}-hint`} className="text-[0.8125rem] text-muted">{hint}</span>}
      </span>
      <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 ${checked ? 'bg-ball' : 'bg-raised'}`}>
        <span
          className={`absolute top-1 left-1 size-5 rounded-full transition-transform duration-200 ease-[var(--ease-spring)] group-active:scale-x-110 ${
            checked ? 'translate-x-5 bg-ink' : 'translate-x-0 bg-muted'
          }`}
        />
      </span>
    </button>
  )
}
