import { Bell, BellOff, Send } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAlerts, type AlertPrefs } from '../lib/push'

const TYPES: { key: keyof AlertPrefs; label: string; hint: string }[] = [
  { key: 'court', label: 'Head to your court', hint: "You've been put on a court." },
  { key: 'next', label: "You're up next", hint: 'You play on the next free court.' },
  { key: 'session', label: 'Session started', hint: 'Someone in your group opened a board.' },
  { key: 'organizer', label: "You're the organizer", hint: 'The board was handed to you.' },
  { key: 'reminder', label: 'Reminders', hint: 'A game or tournament you signed up for starts soon.' },
  { key: 'games', label: 'Games', hint: 'New games and cancellations in your groups.' },
  { key: 'kudos', label: 'Kudos', hint: 'Someone gives you kudos after a game.' },
]

/** Profile → Alerts (M7): this device's switch, alert types, test, guide link. */
export function AlertsSettings() {
  const { support, on, prefs, turnOn, turnOff, setPrefs, test } = useAlerts()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const ref = useRef<HTMLElement>(null)
  const { hash } = useLocation()
  useEffect(() => {
    if (hash === '#alerts') ref.current?.scrollIntoView?.({ block: 'start' })
  }, [hash])

  const run = async (fn: () => Promise<string | null | void>, done?: string) => {
    setBusy(true)
    setMessage(null)
    const error = await fn()
    setBusy(false)
    if (error) setMessage({ ok: false, text: error })
    else if (done) setMessage({ ok: true, text: done })
  }

  return (
    <section ref={ref} id="alerts" aria-labelledby="alerts-title" className="w-full rounded-[1.375rem] bg-surface p-4 text-left shadow-[var(--pk-shadow)]">
      <div className="flex items-center justify-between gap-3">
        <h2 id="alerts-title" className="flex items-center gap-2 text-lg font-extrabold">
          {on ? <Bell className="size-5 text-accent" aria-hidden /> : <BellOff className="size-5 text-muted" aria-hidden />} Turn alerts
        </h2>
        {support === 'ok' && (
          <button
            role="switch"
            aria-checked={on}
            aria-label="Alerts on this device"
            disabled={busy}
            onClick={() => void run(on ? turnOff : turnOn, on ? undefined : "Alerts are on. You'll get one when it's your turn.")}
            className={`relative h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-50 ${on ? 'bg-ball' : 'bg-raised'}`}
          >
            <span className={`absolute top-1 left-1 size-6 rounded-full bg-chalk transition-transform ${on ? 'translate-x-6' : ''}`} />
          </button>
        )}
      </div>

      {support === 'ok' && !on && <p className="mt-2 text-sm text-muted">Get a ping on this device when it's your turn to play.</p>}
      {support === 'install' && (
        <div className="mt-2 text-sm">
          <p className="font-bold">On iPhone, add PICKLE to your Home Screen first:</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
            <li>Tap the Share button in Safari.</li>
            <li>Tap <strong className="text-chalk">Add to Home Screen</strong>, then Add.</li>
            <li>Open PICKLE from your Home Screen and come back here.</li>
          </ol>
        </div>
      )}
      {support === 'unsupported' && <p className="mt-2 text-sm text-muted">This browser can't show alerts. Chrome on Android, or PICKLE added to an iPhone's Home Screen, can.</p>}
      {support === 'demo' && <p className="mt-2 text-sm text-muted">Alerts need the live app (this is demo mode).</p>}

      {support === 'ok' && on && (
        <>
          <fieldset className="mt-3" disabled={busy}>
            <legend className="sr-only">Which alerts</legend>
            <ul className="flex flex-col gap-1">
              {TYPES.map((t) => (
                <li key={t.key}>
                  <label className="flex min-h-12 items-center gap-3 rounded-xl px-1">
                    <input
                      type="checkbox"
                      className="size-5 accent-[var(--color-ball)]"
                      checked={prefs[t.key]}
                      onChange={(e) => void run(() => setPrefs({ ...prefs, [t.key]: e.target.checked }))}
                    />
                    <span>
                      <span className="block font-bold">{t.label}</span>
                      <span className="block text-xs text-muted">{t.hint}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <button className="btn btn-ghost mt-3 w-full" disabled={busy} onClick={() => void run(test, 'Test alert sent. It should arrive in a few seconds.')}>
            <Send className="size-4" aria-hidden /> Send me a test alert
          </button>
        </>
      )}

      {message && (
        <p role={message.ok ? 'status' : 'alert'} className={`mt-3 text-sm font-bold ${message.ok ? 'text-accent' : 'text-fault'}`}>
          {message.text}
        </p>
      )}
      <Link to="/alerts" className="mt-1 inline-flex min-h-11 items-center text-[0.9375rem] font-semibold text-accent underline underline-offset-4">How alerts work</Link>
    </section>
  )
}
