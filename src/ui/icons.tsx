/** A pickleball (lucide has none): the Play tab's icon. Same stroke style as lucide. */
export function PlayIcon({ className = '', ...rest }: { className?: string; 'aria-hidden'?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} {...rest}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="9" cy="9" r="0.75" fill="currentColor" />
      <circle cx="15" cy="9" r="0.75" fill="currentColor" />
      <circle cx="12" cy="13" r="0.75" fill="currentColor" />
      <circle cx="9" cy="16" r="0.75" fill="currentColor" />
      <circle cx="15" cy="16" r="0.75" fill="currentColor" />
    </svg>
  )
}
