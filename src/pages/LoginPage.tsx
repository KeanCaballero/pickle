import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useSession } from '../app/session'
import { Avatar } from '../components/Avatar'
import { Button } from '../ui'
import { PinPad } from '../components/PinPad'
import { auth } from '../app/auth'
import { db } from '../db/schema'

export function LoginPage() {
  const { playerId = '' } = useParams()
  const player = useLiveQuery(async () => (await db.players.get(playerId)) ?? null, [playerId])
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const { signIn } = useSession()
  const navigate = useNavigate()

  useEffect(() => {
    if (pin.length !== 6) return
    let cancelled = false
    auth.signIn(playerId, pin).then((r) => {
      if (cancelled) return
      if (r.ok) {
        signIn(playerId)
        navigate('/home', { replace: true })
      } else {
        setError(r.error)
        setPin('')
      }
    })
    return () => {
      cancelled = true
    }
  }, [pin, playerId, signIn, navigate])

  if (player === null) {
    return (
      <div className="p-8">
        <p>That profile doesn't exist.</p>
        <Button variant="ghost" className="mt-4" to="/profiles">
          Back to profiles
        </Button>
      </div>
    )
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-8">
      <Link to="/profiles" className="pressable -ml-2 inline-flex min-h-11 items-center gap-1 self-start rounded-full pr-3 pl-1 font-semibold text-muted hover:text-text">
        <ChevronLeft className="size-5" aria-hidden /> Not you?
      </Link>
      {player && (
        <div className="mt-6 flex flex-col items-center text-center">
          <Avatar avatar={player.avatar} size="xl" />
          <p className="mt-5 text-sm font-semibold text-muted">Welcome back</p>
          <h1 className="display mt-1 text-[1.875rem]">{player.display_name}</h1>
        </div>
      )}
      <div className="mt-8 flex flex-1 flex-col items-center">
        <p className={`mb-5 text-sm ${error ? 'font-semibold text-fault' : 'text-muted'}`} aria-live="polite" role={error ? 'alert' : undefined}>
          {error ?? 'Enter your 6-digit PIN'}
        </p>
        <PinPad
          label="PIN"
          value={pin}
          error={error !== null}
          onChange={(v) => {
            setError(null)
            setPin(v)
          }}
        />
      </div>
      <p className="mt-8 text-center text-sm text-muted">Forgot your PIN? Ask a PICKLE admin to reset it.</p>
    </div>
  )
}
