import { useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useGame } from '../app/games'
import { gameStore, type Game, type GameStore } from '../app/gameStore'
import { nextWeek } from '../domain/games'
import { Button, Field, PageHeader, Switch } from '../ui'

const pad = (n: number) => String(n).padStart(2, '0')
const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const localTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
const phoneTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

interface Values { date: string; time: string; place: string; note: string; limit: boolean; cap: number }

function valuesFrom(g: Game | null, shiftWeek: boolean): Values {
  if (!g) return { date: '', time: '19:00', place: '', note: '', limit: false, cap: 8 }
  const d = new Date(shiftWeek ? nextWeek(g.startsAt) : g.startsAt)
  return { date: localDate(d), time: localTime(d), place: g.place, note: g.note, limit: g.cap !== null, cap: g.cap ?? 8 }
}

/**
 * Post a game for a group (`mode="new"`, /groups/:id/games/new, optionally
 * ?from=<game> to copy it a week later) or edit one (`mode="edit"`, /games/:id/edit).
 */
export function GameFormPage({ mode, store = gameStore }: { mode: 'new' | 'edit'; store?: GameStore }) {
  const { id = '' } = useParams()
  const [search] = useSearchParams()
  const sourceId = mode === 'edit' ? id : (search.get('from') ?? '')
  const source = useGame(sourceId, store)
  if (sourceId && source === undefined) return null
  const game = sourceId ? (source?.game ?? null) : null
  if (mode === 'edit' && !game) {
    return (
      <div>
        <PageHeader title="Edit game" back={{ to: '/home', label: 'Home' }} />
        <p className="font-semibold">This game isn't available.</p>
      </div>
    )
  }
  const groupId = mode === 'edit' ? game!.groupId : id
  return <GameForm key={sourceId} mode={mode} groupId={groupId} game={game} initial={valuesFrom(game, mode === 'new')} store={store} />
}

function GameForm({ mode, groupId, game, initial, store }: {
  mode: 'new' | 'edit'; groupId: string; game: Game | null; initial: Values; store: GameStore
}) {
  const navigate = useNavigate()
  const [v, setV] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof Values>(k: K, value: Values[K]) => setV((x) => ({ ...x, [k]: value }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const starts = new Date(`${v.date}T${v.time}`)
    if (!v.date || Number.isNaN(starts.getTime())) return setError('Pick a date and time.')
    if (!v.place.trim()) return setError('Add a place.')
    const cap = v.limit ? Math.round(v.cap) : null
    if (cap !== null && (cap < 4 || cap > 64)) return setError('Players must be between 4 and 64.')
    setBusy(true)
    setError(null)
    const input = { startsAt: starts.toISOString(), tz: phoneTz(), place: v.place.trim(), note: v.note.trim(), cap }
    if (mode === 'edit' && game) {
      const r = await store.edit(game.id, input)
      setBusy(false)
      if (!r.ok) return setError(r.error)
      navigate(`/games/${game.id}`, { replace: true })
    } else {
      const r = await store.post({ groupId, ...input })
      setBusy(false)
      if (!r.ok) return setError(r.error)
      navigate(`/games/${r.id}`, { replace: true })
    }
  }

  const back = mode === 'edit' && game ? { to: `/games/${game.id}`, label: 'Game' } : { to: `/groups/${groupId}`, label: 'Group' }
  return (
    <form onSubmit={submit} noValidate>
      <PageHeader title={mode === 'edit' ? 'Edit game' : 'Post a game'} back={back} />
      <div className="grid gap-5">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date" id="game-date" type="date" required value={v.date} onChange={(e) => set('date', e.target.value)} />
          <Field label="Time" id="game-time" type="time" required value={v.time} onChange={(e) => set('time', e.target.value)} />
        </div>
        <Field label="Place" id="game-place" required maxLength={80} autoComplete="off" value={v.place}
          onChange={(e) => set('place', e.target.value)} />
        <Field label="Note (optional)" id="game-note" maxLength={280} autoComplete="off" value={v.note}
          hint="Anything people should know." onChange={(e) => set('note', e.target.value)} />
        <Switch label="Limit players" hint="Extra people go on a waitlist." checked={v.limit} onChange={(on) => set('limit', on)} />
        {v.limit && (
          <div className="pk-stage-item">
            <Field label="Players" id="game-cap" type="number" inputMode="numeric" min={4} max={64} value={v.cap}
              onChange={(e) => set('cap', Number(e.target.value))} />
          </div>
        )}
      </div>
      {error && <p key={error} role="alert" className="pk-text-swap mt-4 text-[0.8125rem] font-semibold text-fault">{error}</p>}
      <Button type="submit" className="mt-6 w-full" loading={busy}>{mode === 'edit' ? 'Save changes' : 'Post game'}</Button>
    </form>
  )
}
