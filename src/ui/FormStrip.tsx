import type { Result } from '../domain/stats'

/** Last 5 results as small dots, newest first, read out in words. */
export function FormStrip({ form, className = '' }: { form: Result[]; className?: string }) {
  const last = form.slice(0, 5)
  if (last.length === 0) return null
  return (
    <span role="img" aria-label={`Last ${last.length}: ${last.map((r) => (r === 'W' ? 'won' : 'lost')).join(', ')}`}
      className={`inline-flex shrink-0 items-center gap-1 ${className}`} data-form-strip>
      {last.map((r, i) => <span key={i} className={`size-2.5 rounded-full ${r === 'W' ? 'bg-win' : 'bg-line'}`} />)}
    </span>
  )
}
