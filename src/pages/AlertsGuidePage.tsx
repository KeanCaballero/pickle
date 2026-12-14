import { ArrowLeft, Bell } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useSession } from '../app/session'
import { Logo } from '../components/Logo'
import { isIos } from '../lib/push'

const ALERTS = [
  ['Head to Court 2', 'You’ve been put on a court, with who you’re playing with and against.'],
  ['You’re up next', 'You play on the next court that frees up.'],
  ['Session started', 'Someone in your group opened a board (you’re not on it yet).'],
  ['You’re the organizer now', 'The board was handed to you.'],
  ['Starts in 30 minutes', 'A tournament you signed up for is about to start. During a tournament you also get Head to Court.'],
] as const

function Steps({ title, children, first }: { title: string; children: ReactNode; first?: boolean }) {
  return (
    <section aria-label={title} className={`rounded-[var(--radius-panel)] bg-surface p-5 ${first ? 'ring-2 ring-accent' : ''}`}>
      <h2 className="text-lg font-extrabold">{title}{first && <span className="ml-2 text-xs font-bold text-accent">This device</span>}</h2>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed">{children}</ol>
    </section>
  )
}

/** /alerts — how to turn on turn alerts on each kind of phone (M7). Open to anyone. */
export function AlertsGuidePage() {
  const { playerId } = useSession()
  const ios = isIos()
  const iphone = (
    <Steps key="ios" title="On iPhone or iPad" first={ios}>
      <li>Open PICKLE in <strong>Safari</strong> (iOS 16.4 or newer).</li>
      <li>Tap the <strong>Share</strong> button, then <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li>
      <li>Open PICKLE from the new <strong>Home Screen icon</strong>, not from Safari. Alerts only work from the icon.</li>
      <li>Go to <strong>Profile → Turn alerts</strong> and switch it on.</li>
      <li>Tap <strong>Allow</strong> when your iPhone asks.</li>
      <li>Tap <strong>Send me a test alert</strong> to check.</li>
    </Steps>
  )
  const android = (
    <Steps key="android" title="On Android" first={!ios && /Android/.test(navigator.userAgent)}>
      <li>Open PICKLE in <strong>Chrome</strong>. Installing it (menu → <strong>Add to Home screen</strong>) is optional but handy.</li>
      <li>Go to <strong>Profile → Turn alerts</strong> and switch it on.</li>
      <li>Tap <strong>Allow</strong> when Chrome asks.</li>
      <li>Tap <strong>Send me a test alert</strong> to check.</li>
    </Steps>
  )

  return (
    <div className="mx-auto min-h-dvh max-w-2xl px-5 pt-4 pb-16">
      <header className="flex items-center justify-between">
        <Logo />
        <Link to={playerId ? '/me' : '/'} className="btn btn-ghost min-h-10 px-3 text-xs">
          <ArrowLeft className="size-4" aria-hidden /> Back
        </Link>
      </header>

      <h1 className="display mt-8 flex items-center gap-3 text-[1.875rem]"><Bell className="size-9 text-accent" aria-hidden /> Turn alerts</h1>
      <p className="mt-3 text-muted">
        PICKLE can ping your phone when it&rsquo;s your turn, so you can sit, chat or grab water without watching the board.
        Alerts are off until you turn them on, and you choose which ones you get.
      </p>

      <h2 className="mt-8 text-xl font-extrabold">What you&rsquo;ll get</h2>
      <ul className="mt-3 flex flex-col gap-2">
        {ALERTS.map(([title, text]) => (
          <li key={title} className="rounded-xl bg-raised px-4 py-3">
            <span className="block font-bold">{title}</span>
            <span className="block text-sm text-muted">{text}</span>
          </li>
        ))}
      </ul>

      <h2 className="mt-8 text-xl font-extrabold">Turn them on</h2>
      <div className="mt-3 flex flex-col gap-3">
        {ios ? [iphone, android] : [android, iphone]}
        <Steps title="On a computer">
          <li>Chrome, Edge and Firefox work while the browser is open. Use <strong>Profile → Turn alerts</strong>.</li>
        </Steps>
      </div>

      <h2 className="mt-8 text-xl font-extrabold">Not getting alerts?</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed">
        <li>Check <strong>Focus / Do Not Disturb</strong> is off, and the sound or vibration is on.</li>
        <li>
          Check PICKLE is allowed to notify you. iPhone: <strong>Settings → Notifications → PICKLE</strong>. Android: <strong>Settings → Apps → Chrome
          (or PICKLE) → Notifications</strong>, or tap the lock icon by the address in Chrome → <strong>Permissions</strong>.
        </li>
        <li>On iPhone, open PICKLE from the Home Screen icon. In a Safari tab, alerts can&rsquo;t be turned on.</li>
        <li>If you tapped <strong>Don&rsquo;t Allow</strong> before, allow it in the settings above, then switch alerts off and on.</li>
        <li>Battery saver can delay alerts by a little.</li>
        <li>Still nothing? Tap <strong>Send me a test alert</strong> on your profile. If that doesn&rsquo;t arrive, switch alerts off and on again.</li>
      </ul>

      <h2 className="mt-8 text-xl font-extrabold">Good to know</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed">
        <li>Alerts come during a live session on the board or a tournament, plus the tournament reminder.</li>
        <li>You don&rsquo;t get an alert for a change you made yourself.</li>
        <li>If PICKLE is open on your screen, a banner shows at the top instead of a phone alert (on iPhone you get the phone alert).</li>
        <li>Each device has its own switch. <strong>Switch player</strong> turns alerts off on that device.</li>
        <li>Tap an alert to open the board for that group.</li>
      </ul>

      {playerId && (
        <Link to="/profile#alerts" className="btn btn-primary mt-10 w-full">Go to my alerts</Link>
      )}
    </div>
  )
}
