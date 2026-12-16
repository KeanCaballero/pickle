import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

/** Grouped list on a card, with dividers between rows. */
export function List({ label, children, className = '' }: { label?: string; children: ReactNode; className?: string }) {
  return (
    <ul aria-label={label} className={`divide-y divide-line overflow-hidden rounded-[1.375rem] bg-surface shadow-[var(--pk-shadow)] ${className}`}>
      {children}
    </ul>
  )
}

interface RowProps {
  to?: string
  /** Another site, opened in a new tab. */
  href?: string
  onClick?: () => void
  leading?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  trailing?: ReactNode
  chevron?: boolean
  /** The row for the page that's open beside the list (tablet). */
  current?: boolean
}

/** One row: the whole row is the tap target when it links or acts. */
export function ListRow({ to, href, onClick, leading, title, subtitle, trailing, chevron, current }: RowProps) {
  const body = (
    <>
      {leading && <span className="shrink-0">{leading}</span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{title}</span>
        {subtitle && <span className="mt-0.5 block truncate text-[0.8125rem] text-muted">{subtitle}</span>}
      </span>
      {trailing && <span className="shrink-0">{trailing}</span>}
      {chevron && <ChevronRight className="pk-row-chevron size-5 shrink-0 text-muted" aria-hidden />}
    </>
  )
  const cls = 'flex min-h-15 w-full items-center gap-3 px-4 py-3 text-left'
  return (
    <li>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className={`pk-row-interactive ${cls} hover:bg-raised`}>{body}</a>
      ) : to ? (
        <Link to={to} viewTransition aria-current={current ? 'page' : undefined} className={`pk-row-interactive ${cls} ${current ? 'bg-raised' : 'hover:bg-raised'}`}>{body}</Link>
      ) : onClick ? (
        <button type="button" onClick={onClick} className={`pk-row-interactive ${cls} hover:bg-raised`}>{body}</button>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  )
}
