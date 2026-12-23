import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { auth } from '../app/auth'
import { savePendingJoin } from '../app/pendingJoin'
import { useSession } from '../app/session'
import { Button, PageHeader } from '../ui'

/**
 * /join/<code> (M10), from a shared link or QR. Signed out: keep the code and
 * sign in first. Signed in: join, then open the group. Shows no group data
 * until the join succeeds.
 */
export function JoinPage() {
  const { code = '' } = useParams()
  const { playerId, player } = useSession()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    if (!playerId || player === null) {
      started.current = true
      savePendingJoin(code)
      navigate('/profiles', { replace: true })
      return
    }
    if (player === undefined) return // still loading the signed-in player
    started.current = true
    void auth.joinGroup(code).then((r) => {
      if (r.ok) navigate(`/groups/${r.value.groupId}`, { replace: true })
      else setError(r.error)
    })
  }, [code, playerId, player, navigate])

  return (
    <div className="mx-auto max-w-[560px] px-5 pt-[max(1rem,env(safe-area-inset-top))]">
      <PageHeader title="Join a group" />
      {error ? (
        <div className="pk-stage-item">
          <p role="alert" className="pk-text-swap font-semibold text-fault">{error}</p>
          <Button className="mt-6 w-full" to="/groups">Enter a code</Button>
        </div>
      ) : (
        <p role="status" className="pk-text-swap inline-flex items-center gap-2.5 text-muted">
          <span className="size-4 animate-spin rounded-full border-2 border-accent border-t-transparent" aria-hidden />
          Joining…
        </p>
      )}
    </div>
  )
}
