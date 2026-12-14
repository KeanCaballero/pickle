import { ChevronLeft } from 'lucide-react'
import type { InputHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'

/** Top of every screen: optional back link, the one h1, an optional action. Clear of the notch. */
export function PageHeader({ title, back, action, status }: { title: string; back?: { to: string; label: string }; action?: ReactNode; status?: ReactNode }) {
  return (
    <header className="pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
      {(back || status) && (
        <div className="-ml-2 flex min-h-11 items-center justify-between gap-2">
          {back ? (
            <Link to={back.to} viewTransition aria-label={`Back to ${back.label}`} className="pressable inline-flex min-h-11 items-center gap-1 rounded-full pr-3 pl-1 font-semibold text-muted hover:text-text">
              <ChevronLeft className="size-5" aria-hidden />
              <span aria-hidden>{back.label}</span>
            </Link>
          ) : <span />}
          {status}
        </div>
      )}
      <div className="mt-1 flex items-center justify-between gap-3">
        <h1 className="display min-w-0 text-[1.875rem] break-words">{title}</h1>
        {action}
      </div>
    </header>
  )
}

/** The screen's main action, fixed above the tab bar (above the screen bottom on tablets). */
export function ActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 border-t border-line bg-page/95 px-5 py-3 backdrop-blur md:bottom-0 md:left-[5.5rem] md:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto flex max-w-[560px] gap-2 md:max-w-[720px]">{children}</div>
    </div>
  )
}

/** Labelled text input. 16px+ so iPhones don't zoom; hint and error are announced. */
export function Field({ label, id, hint, error, className = '', ...rest }: { label: string; id: string; hint?: string; error?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div className={className}>
      <label htmlFor={id} className="label mb-2 block">{label}</label>
      <input id={id} aria-describedby={describedBy} aria-invalid={error ? true : undefined} className="field" {...rest} />
      {hint && <p id={`${id}-hint`} className="mt-2 text-[0.8125rem] text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-2 text-[0.8125rem] font-semibold text-fault">{error}</p>}
    </div>
  )
}
