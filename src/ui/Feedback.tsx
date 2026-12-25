import type { LucideIcon } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

/** An empty screen is an invitation to act: icon, one line, one action. */
export function EmptyState({ icon: Icon, title, action, className = '' }: { icon: LucideIcon; title: string; action?: ReactNode; className?: string }) {
  return (
    <div className={`flex flex-col items-center gap-3 rounded-[1.375rem] border border-dashed border-line px-6 py-8 text-center ${className}`}>
      <Icon className="size-7 text-muted" aria-hidden />
      <p className="text-[0.9375rem] text-muted">{title}</p>
      {action}
    </div>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`pk-skeleton rounded-[1.375rem] bg-raised ${className}`} />
}

/** Placeholder shaped like a page: a title, then three blocks. Never a blank screen. */
export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading" aria-busy="true" className="flex flex-col gap-4">
      <Skeleton className="h-8 w-2/5 rounded-xl" />
      <Skeleton className="h-36" />
      <Skeleton className="h-20" />
      <Skeleton className="h-20" />
    </div>
  )
}

/** Before the app chunk arrives: page color, a content placeholder and the tab bar's shape. */
export function AppSkeleton() {
  return (
    <div className="min-h-dvh bg-page px-5 pt-[max(1rem,env(safe-area-inset-top))]">
      <div className="mx-auto max-w-[560px]"><PageSkeleton /></div>
      <div aria-hidden className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] mx-auto flex max-w-[540px] items-center gap-2 md:hidden">
        <div className="h-[3.75rem] flex-1 rounded-[2rem] border border-line bg-surface/90" />
        <div className="size-[3.65rem] shrink-0 rounded-full border border-line bg-surface/90" />
      </div>
    </div>
  )
}

const ToastCtx = createContext<(text: string) => void>(() => {})
export const useToast = () => useContext(ToastCtx)

/** One message at a time, above the tabs, gone after 3 seconds. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [text, setText] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const show = useCallback((t: string) => {
    setText(t)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setText(null), 3000)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[calc(5.85rem+env(safe-area-inset-bottom))] z-50 flex justify-center md:bottom-6">
        {text && <p key={text} className="pk-toast rounded-full bg-text px-4 py-3 text-[0.9375rem] font-semibold text-page shadow-lg">{text}</p>}
      </div>
    </ToastCtx.Provider>
  )
}
