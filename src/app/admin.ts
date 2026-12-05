import { useEffect, useState } from 'react'
import { auth } from './auth'
import { useSession } from './session'

/** undefined while checking; false for everyone who isn't a PICKLE admin. */
export function useIsAdmin(): boolean | undefined {
  const { playerId } = useSession()
  const [admin, setAdmin] = useState<{ for: string | null; value: boolean } | null>(null)
  useEffect(() => {
    let live = true
    void auth.isAdmin().then((value) => live && setAdmin({ for: playerId, value }))
    return () => {
      live = false
    }
  }, [playerId])
  return admin && admin.for === playerId ? admin.value : undefined
}
