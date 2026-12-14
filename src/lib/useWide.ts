import { useEffect, useState } from 'react'

const QUERY = '(min-width: 768px)'
const read = () => typeof matchMedia === 'function' && matchMedia(QUERY).matches

/** True on tablets and wider (768px+), kept current as the window changes. */
export function useWide(): boolean {
  const [wide, setWide] = useState(read)
  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const mq = matchMedia(QUERY)
    const on = () => setWide(mq.matches)
    mq.addEventListener?.('change', on)
    return () => mq.removeEventListener?.('change', on)
  }, [])
  return wide
}
