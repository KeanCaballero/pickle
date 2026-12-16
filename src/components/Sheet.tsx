import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  open: boolean
  onClose: () => void
  title: string
  /** Larger studio dialog width on tablet/desktop (e.g. Particle FX Locker). */
  wide?: boolean
  children: ReactNode
}

/** Accessible bottom sheet built on the native <dialog> (focus trap + Esc). */
export function Sheet({ open, onClose, title, wide = false, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal?.()
    if (!open && d.open) d.close?.()
  }, [open])

  return (
    <dialog
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className={`m-0 mt-auto w-full max-w-none bg-transparent p-0 text-chalk backdrop:bg-black/75 sm:m-auto ${wide ? 'sm:max-w-2xl lg:max-w-3xl' : 'sm:max-w-md'}`}
    >
      <div className={`rounded-t-[1.75rem] border-t border-line bg-surface shadow-[var(--pk-shadow)] px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-[1.75rem] sm:border sm:px-6 sm:pb-6 ${wide ? 'max-h-[92dvh] flex flex-col overflow-hidden' : ''}`}>
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line sm:hidden" />
        <div className="mb-5 flex items-start justify-between gap-3">
          <h2 className="display text-2xl">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-mt-1 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-raised hover:text-chalk">
            <X className="size-5" aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
