import type { Result } from '../domain/stats'

/** Recent results as W/L chips, newest first. Text + colour. */
export function Form({ form, label = 'Recent form' }: { form: Result[]; label?: string }) {
  if (form.length === 0) return null
  return (
    <span className="flex gap-1" aria-label={`${label}: ${form.join(' ')}`} role="img">
      {form.map((r, i) => (
        <span key={i} aria-hidden className={`grid size-5 place-items-center rounded text-[0.625rem] font-black ${r === 'W' ? 'bg-pickle text-court' : 'bg-raised text-muted'}`}>
          {r}
        </span>
      ))}
    </span>
  )
}
