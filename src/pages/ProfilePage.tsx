import { Bug, Download, History, LogOut, ShieldCheck } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useIsAdmin } from '../app/admin'
import { auth } from '../app/auth'
import { useSession } from '../app/session'
import { useTheme, type ThemePref } from '../app/theme'
import { AccountPrivacySection } from '../components/AccountPrivacySection'
import { AlertsSettings } from '../components/AlertsSettings'
import { PlayerOverview } from '../components/PlayerOverview'
import { useInstall } from '../lib/install'
import { turnOffAlerts } from '../lib/push'
import { canVibrate, useVibrationSetting } from '../lib/vibration'
import { List, ListRow, PageHeader, Segmented, Switch } from '../ui'

const REPORT_URL = 'https://github.com/KeanCaballero/pickle/issues/new'
const icon = (Icon: typeof Bug) => <Icon className="size-5 text-muted" aria-hidden />

/** Me: your PickleRank, stats and partners, then your settings. */
export function ProfilePage() {
  const { player, signOut } = useSession()
  const navigate = useNavigate()
  const admin = useIsAdmin()
  const theme = useTheme()
  const install = useInstall()
  if (!player) return null

  async function switchPlayer() {
    await turnOffAlerts()
    await auth.signOut()
    signOut()
    navigate('/profiles', { replace: true })
  }

  return (
    <div className="pb-6">
      <PageHeader title="Me" />
      <PlayerOverview playerId={player.id} self showSettingsJump />
      <p className="mt-4 text-[0.8125rem] text-muted">Playing since {new Date(player.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>

      <section id="me-settings" className="pk-stage-item mt-7 scroll-mt-20">
        <h2 className="mb-3 text-[0.9375rem] font-semibold">Settings</h2>
        <div className="grid gap-5 md:grid-cols-2 md:items-start">
          <div className="flex min-w-0 flex-col gap-5">
            <AlertsSettings />
            <AccountPrivacySection />
          </div>
          <div className="flex min-w-0 flex-col gap-5">
            <section aria-labelledby="appearance-title">
              <h3 id="appearance-title" className="label mb-2">Appearance</h3>
              <Segmented<ThemePref> label="Appearance" value={theme.pref} onChange={theme.setPref} options={[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']]} />
            </section>
            {canVibrate() && <VibrationSetting />}
            <List label="More">
              <ListRow to="/matches" leading={icon(History)} title="Your games" chevron />
              {!install.installed && (install.canPrompt
                ? <ListRow onClick={() => void install.prompt()} leading={icon(Download)} title="Install app" subtitle="Add PICKLE to your home screen" />
                : <ListRow to="/alerts" leading={icon(Download)} title="Install app" subtitle="Add PICKLE to your home screen" chevron />)}
              <ListRow href={REPORT_URL} leading={icon(Bug)} title="Report a problem" subtitle="Opens GitHub in a new tab" />
              {admin && <ListRow to="/admin" leading={icon(ShieldCheck)} title="Admin" chevron />}
              <ListRow onClick={() => void switchPlayer()} leading={icon(LogOut)} title="Switch player" />
            </List>
          </div>
        </div>
      </section>
    </div>
  )
}

function VibrationSetting() {
  const [on, set] = useVibrationSetting()
  return (
    <section aria-labelledby="vibration-title">
      <h3 id="vibration-title" className="label mb-2">Vibration</h3>
      <Switch label="Vibrate on each point" hint="A short buzz when you tap a score" checked={on} onChange={set} />
    </section>
  )
}
