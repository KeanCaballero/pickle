import type { ReactNode } from 'react'

export type ChipTone = 'win' | 'loss' | 'neutral' | 'live'

const TONE: Record<ChipTone, string> = {
  win: 'bg-pickle text-ink',
  loss: 'bg-raised text-muted',
  neutral: 'bg-raised text-text',
  live: 'bg-paddle text-ink',
}

/** Small status chip: at least 22px, 12px bold. */
export function Chip({ tone, children, label, className = '' }: { tone: ChipTone; children: ReactNode; label?: string; className?: string }) {
  return (
    <span aria-label={label} role={label ? 'img' : undefined} className={`inline-grid h-[1.375rem] min-w-[1.375rem] place-items-center rounded-md px-1.5 text-xs font-extrabold ${TONE[tone]} ${className}`}>
      <span aria-hidden={label ? true : undefined}>{children}</span>
    </span>
  )
}
