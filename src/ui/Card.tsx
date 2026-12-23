import type { ReactNode } from 'react'

/** Surface card: 22px corners, hairline shadow in the light theme. */
export function Card({ as: Tag = 'div', className = '', children, ...rest }: { as?: 'div' | 'section' | 'article'; className?: string; children: ReactNode; 'aria-label'?: string }) {
  return (
    <Tag className={`rounded-[1.375rem] bg-surface shadow-[var(--pk-shadow)] ${className}`} {...rest}>
      {children}
    </Tag>
  )
}

/** A labelled number tile. */
export function Stat({ label, value, sub, className = '' }: { label: string; value: ReactNode; sub?: ReactNode; className?: string }) {
  return (
    <div className={`pk-card-hover rounded-[1.375rem] bg-surface p-4 shadow-[var(--pk-shadow)] ${className}`}>
      <p className="text-[0.8125rem] font-semibold text-muted">{label}</p>
      <p className="numeric mt-1.5 text-[1.75rem] leading-none font-semibold tracking-tight">{value}</p>
      {sub && <p className="mt-1 text-[0.8125rem] text-muted">{sub}</p>}
    </div>
  )
}
