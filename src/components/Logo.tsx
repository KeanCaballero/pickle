export function Logo({ className = '' }: { className?: string }) {
  return (
    <span data-animate="logo" className={`display inline-flex items-baseline text-2xl tracking-tight ${className}`}>
      PICKLE<span className="text-accent">.</span>
    </span>
  )
}
