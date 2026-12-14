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
  return <div aria-hidden className={`animate-pulse rounded-[1.375rem] bg-raised motion-reduce:animate-none ${className}`} />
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
      <div aria-hidden className="fixed inset-x-0 bottom-0 h-[calc(4rem+env(safe-area-inset-bottom))] border-t border-line bg-page" />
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
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 flex justify-center md:bottom-6">
        {text && <p className="rounded-full bg-text px-4 py-3 text-[0.9375rem] font-semibold text-page shadow-lg">{text}</p>}
      </div>
    </ToastCtx.Provider>
  )
}
