import type { LucideIcon } from 'lucide-react'
import { LoaderCircle } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react'
import { Link } from 'react-router-dom'

export type ButtonVariant = 'primary' | 'quiet' | 'ghost' | 'danger'

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'pk-btn-primary bg-ball text-ink hover:bg-ball-deep',
  quiet: 'pk-btn-quiet bg-raised text-text hover:brightness-110',
  ghost: 'pk-btn-ghost border border-line text-text hover:bg-raised',
  danger: 'pk-btn-danger border border-line text-fault',
}
const SIZE = { md: 'min-h-11 px-4 text-[0.9375rem]', lg: 'min-h-13 px-5 text-base' }

export const buttonClass = (variant: ButtonVariant = 'primary', size: 'md' | 'lg' = 'lg', extra = '') =>
  `pressable inline-flex items-center justify-center gap-2 rounded-full font-bold select-none disabled:opacity-40 disabled:pointer-events-none ${VARIANT[variant]} ${SIZE[size]} ${extra}`

type Props = {
  variant?: ButtonVariant
  size?: 'md' | 'lg'
  loading?: boolean
  icon?: LucideIcon
  to?: string
  /** A plain link on this page (e.g. "#how") or another site. */
  href?: string
  children?: ReactNode
  ref?: Ref<HTMLButtonElement>
} & ButtonHTMLAttributes<HTMLButtonElement>

/** The one button. `to` makes it a link; `loading` makes it busy and disabled. */
export function Button({ variant = 'primary', size = 'lg', loading, icon: Icon, to, href, children, className = '', disabled, type = 'button', ...rest }: Props) {
  const cls = buttonClass(variant, size, className)
  const inner = (
    <>
      {loading ? (
        <span key="loading" className="pk-icon-swap inline-flex">
          <LoaderCircle className="size-5 animate-spin" aria-hidden />
        </span>
      ) : (
        Icon && (
          <span key="icon" className="pk-icon-swap inline-flex">
            <Icon className="pk-btn-ico size-5" aria-hidden />
          </span>
        )
      )}
      {children}
    </>
  )
  if (to && !disabled) return <Link to={to} viewTransition className={cls}>{inner}</Link>
  if (href && !disabled) return <a href={href} className={cls}>{inner}</a>
  return (
    <button type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {inner}
    </button>
  )
}

export function IconButton({ label, icon: Icon, to, onClick, className = '', pressed }: { label: string; icon: LucideIcon; to?: string; onClick?: () => void; className?: string; pressed?: boolean }) {
  const cls = `pk-btn-icon inline-grid size-11 shrink-0 place-items-center rounded-full text-text hover:bg-raised ${className}`
  if (to) return <Link to={to} viewTransition aria-label={label} className={cls}><Icon className="pk-btn-ico size-5" aria-hidden /></Link>
  return (
    <button type="button" aria-label={label} aria-pressed={pressed} onClick={onClick} className={cls}>
      <Icon className="pk-btn-ico size-5" aria-hidden />
    </button>
  )
}
