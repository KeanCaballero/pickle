import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, HelpCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { auth } from '../app/auth'
import { useSession } from '../app/session'
import { Avatar } from '../components/Avatar'
import { Logo } from '../components/Logo'
import { PinPad } from '../components/PinPad'
import { db } from '../db/schema'
import { Button } from '../ui'

const PIN_LENGTH = 6

function ForgotPin({ className = '' }: { className?: string }) {
  return (
    <p className={`items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-2 text-[0.8125rem] text-muted ${className}`}>
      <HelpCircle className="size-4 shrink-0" aria-hidden /> Forgot your PIN? Ask an admin to reset it.
    </p>
  )
}

/**
 * PIN sign-in. Phone: one column, the keypad in thumb reach. Wide screens:
 * who you are on the left, the keypad in a card on the right.
 */
export function LoginPage() {
  const { playerId = '' } = useParams()
  const player = useLiveQuery(async () => (await db.players.get(playerId)) ?? null, [playerId])
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const { signIn } = useSession()
  const navigate = useNavigate()
  const verifying = pin.length === PIN_LENGTH && !error

  useEffect(() => {
    if (pin.length !== PIN_LENGTH) return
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
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] md:max-w-4xl md:px-10 md:pt-8">
      <header className="flex items-center justify-between gap-3 md:flex-row-reverse">
        <Link to="/profiles" aria-disabled={verifying || undefined}
          className={`pressable inline-flex min-h-11 items-center gap-1 rounded-full border border-line bg-surface pr-4 pl-2.5 text-[0.875rem] font-semibold text-muted hover:text-text ${verifying ? 'pointer-events-none opacity-40' : ''}`}>
          <ChevronLeft className="size-[1.125rem]" aria-hidden /> Not you?
        </Link>
        <Logo />
      </header>

      <main className="my-auto grid w-full items-center gap-6 py-5 md:grid-cols-2 md:gap-14 md:py-8">
        <section aria-label="Returning player" className="pk-stage-item flex flex-col items-center text-center md:items-start md:text-left">
          {player && (
            <>
              <span className={`rounded-full border-2 p-1 transition-colors ${verifying ? 'border-accent' : 'border-line'}`}>
                <Avatar avatar={player.avatar} size="lg" />
              </span>
              <p className="mt-3 text-[0.875rem] font-semibold text-muted">Welcome back</p>
              <h1 className="display mt-0.5 text-[2rem] leading-tight md:text-[2.75rem]">{player.display_name}</h1>
              <p className="mt-3 hidden max-w-xs text-[0.9375rem] text-muted md:block">
                Enter your PIN to score games, check your PickleRank and see your group.
              </p>
              <ForgotPin className="mt-6 hidden md:inline-flex" />
            </>
          )}
        </section>

        <section aria-label="PIN entry" className="pk-stage-item flex flex-col items-center md:rounded-[1.75rem] md:border md:border-line md:bg-surface md:px-8 md:py-9">
          <p className="mb-3 text-[0.9375rem] text-muted md:mb-4 md:text-text">Enter your 6-digit PIN</p>
          <PinPad
            label="PIN"
            length={PIN_LENGTH}
            value={pin}
            state={verifying ? 'verifying' : error ? 'error' : 'idle'}
            message={error}
            onChange={(v) => {
              setError(null)
              setPin(v)
            }}
          />
        </section>
      </main>

      <footer className="flex justify-center md:hidden">
        <ForgotPin className="inline-flex" />
      </footer>
    </div>
  )
}
