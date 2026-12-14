import type { Result } from '../domain/stats'
import { Chip } from '../ui/Chip'

/** Recent results as W/L chips, newest first, read out in words. */
export function Form({ form, label = 'Recent form', className = '' }: { form: Result[]; label?: string; className?: string }) {
  if (form.length === 0) return null
  return (
    <span className={`flex gap-1 ${className}`} role="img" aria-label={`${label}: ${form.map((r) => (r === 'W' ? 'won' : 'lost')).join(', ')}`}>
      {form.map((r, i) => (
        <Chip key={i} tone={r === 'W' ? 'win' : 'loss'}>{r}</Chip>
      ))}
    </span>
  )
}
