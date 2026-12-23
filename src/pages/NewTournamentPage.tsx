import { Button, Field, PageHeader, Segmented } from '../ui'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { tournamentStore, type TournamentStore } from '../app/tournamentStore'
import { FORMAT_LABEL } from '../app/tournamentText'
import { db } from '../db/schema'
import { newTournament, type TournamentFormat } from '../domain/tournament'
import type { MatchFormat } from '../domain/types'

/** Today + 7 days at 9:00, as values for the date and time fields. */
function defaultStart() {
  const d = new Date(Date.now() + 7 * 864e5)
  const pad = (n: number) => String(n).padStart(2, '0')
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: '09:00' }
}

const FORMAT_HELP: Record<TournamentFormat, string> = {
  round_robin: 'Everyone plays everyone. Best record wins.',
  single_elim: 'Lose once and you’re out. Top seeds get byes.',
  pools: 'Small groups play round robin, then the best go to a bracket.',
  double_elim: 'Lose twice and you’re out. A loss drops you to the losers bracket.',
}

/** Create a tournament for a group (M8). */
export function NewTournamentPage({ store = tournamentStore }: { store?: TournamentStore }) {
  const { id: groupId = '' } = useParams()
  const group = useLiveQuery(() => db.groups.get(groupId), [groupId], null)
  const navigate = useNavigate()
  const start = defaultStart()
  const [name, setName] = useState('')
  const [date, setDate] = useState(start.date)
  const [time, setTime] = useState(start.time)
  const [format, setFormat] = useState<TournamentFormat>('round_robin')
  const [matchFormat, setMatchFormat] = useState<MatchFormat>('doubles')
  const [target, setTarget] = useState<11 | 15>(11)
  const [courts, setCourts] = useState(2)
  const [advance, setAdvance] = useState<1 | 2 | 3>(2)
  const [thirdPlace, setThirdPlace] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || !name.trim()) return
    const startsAt = new Date(`${date}T${time}`)
    if (Number.isNaN(startsAt.getTime())) return setError('Pick a date and time.')
    setBusy(true)
    setError(null)
    const state = newTournament({
      name: name.trim(), startsAt: startsAt.toISOString(), format, matchFormat, target, courts,
      advance, thirdPlace: (format === 'single_elim' || format === 'pools') && thirdPlace,
    })
    const r = await store.create(groupId, state)
    setBusy(false)
    if (!r.ok) return setError(r.error)
    navigate(`/tournaments/${r.id}`, { replace: true })
  }

  if (group === null) return null

  return (
    <form onSubmit={submit}>
      <PageHeader title="New tournament" back={{ to: `/groups/${groupId}`, label: group?.name ?? 'Group' }} />

      <Field id="t-name" label="Name" className="mt-6" maxLength={40} required placeholder="Winter Cup" value={name} onChange={(e) => setName(e.target.value)} />

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Field id="t-date" label="Date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        <Field id="t-time" label="Start time" type="time" required value={time} onChange={(e) => setTime(e.target.value)} />
      </div>

      <h2 className="label mt-6 mb-2">Format</h2>
      <div role="radiogroup" aria-label="Format" className="flex flex-col gap-2">
        {(Object.keys(FORMAT_LABEL) as TournamentFormat[]).map((f) => (
          <button key={f} type="button" role="radio" aria-checked={format === f} onClick={() => setFormat(f)}
            className={`pressable min-h-11 rounded-[1.375rem] px-4 py-3 text-left ${format === f ? 'pk-confirm-pulse bg-ball text-ink' : 'bg-surface shadow-[var(--pk-shadow)] hover:bg-raised'}`}>
            <span className="block font-semibold">{FORMAT_LABEL[f]}</span>
            <span className={`block text-sm ${format === f ? 'opacity-80' : 'text-muted'}`}>{FORMAT_HELP[f]}</span>
          </button>
        ))}
      </div>

      <Choice label="Teams" value={matchFormat} onChange={setMatchFormat} options={[['doubles', 'Doubles'], ['singles', 'Singles']]} />
      <Choice label="Games to" value={target} onChange={setTarget} options={[[11, '11'], [15, '15']]} note="One game per match, win by 2." />

      <label htmlFor="t-courts" className="label mt-6 mb-2 block">Courts</label>
      <select id="t-courts" className="field w-full" value={courts} onChange={(e) => setCourts(Number(e.target.value))}>
        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n} {n === 1 ? 'court' : 'courts'}</option>)}
      </select>

      {format === 'pools' && (
        <div className="pk-stage-item">
          <Choice label="From each pool, advance" value={advance} onChange={setAdvance} options={[[1, 'Top 1'], [2, 'Top 2'], [3, 'Top 3']]} />
        </div>
      )}
      {(format === 'single_elim' || format === 'pools') && (
        <label className="pk-stage-item mt-6 flex min-h-12 cursor-pointer items-center gap-3">
          <input type="checkbox" className="size-5 accent-[var(--color-ball)]" checked={thirdPlace} onChange={(e) => setThirdPlace(e.target.checked)} />
          <span className="font-semibold">Play a 3rd place match</span>
        </label>
      )}

      {error && <p key={error} role="alert" className="pk-text-swap mt-4 text-sm font-medium text-fault">{error}</p>}
      <Button type="submit" className="mt-8 w-full" loading={busy} disabled={busy || !name.trim()}>{busy ? 'Creating…' : 'Create tournament'}</Button>
      <p className="mt-3 text-center text-sm text-muted">You run it. Players sign up on the tournament page.</p>
    </form>
  )
}

function Choice<T extends string | number>({ label, value, onChange, options, note }: {
  label: string; value: T; onChange: (v: T) => void; options: [T, string][]; note?: ReactNode
}) {
  return (
    <div className="mt-6">
      <h2 className="label mb-2">{label}</h2>
      <Segmented label={label} value={value} onChange={onChange} options={options} />
      {note && <p className="mt-2 text-sm text-muted">{note}</p>}
    </div>
  )
}
