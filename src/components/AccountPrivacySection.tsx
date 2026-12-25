import { CircleHelp, Download, Eye, KeyRound, Shield, Sparkles, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { auth } from '../app/auth'
import { useSession } from '../app/session'
import { triggerAppTourReplay } from '../app/tourEvents'
import { db } from '../db/schema'
import {
  buildPlayerDataExport,
  exportFilename,
  loadPrivacySettings,
  savePrivacySettings,
  type PrivacySettings,
} from '../domain/privacy'
import { turnOffAlerts } from '../lib/push'
import { supabase } from '../lib/supabase'
import { Button, List, ListRow, Switch } from '../ui'
import { OnboardingWalkthrough } from './OnboardingFlow'
import { Sheet } from './Sheet'

/**
 * Player Privacy, Data Export & Account Recovery/Deletion settings (M28).
 */
export function AccountPrivacySection() {
  const { player, signOut } = useSession()
  const navigate = useNavigate()
  const [privacy, setPrivacy] = useState<PrivacySettings>(() => loadPrivacySettings(player?.id ?? ''))
  const [exportStatus, setExportStatus] = useState<string | null>(null)
  const [privacyOpen, setPrivacyOpen] = useState(false)
  const [manageOpen, setManageOpen] = useState(false)
  const [tourOpen, setTourOpen] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [busy, setBusy] = useState(false)

  if (!player) return null

  function updatePrivacy(patch: Partial<PrivacySettings>) {
    const next = { ...privacy, ...patch }
    setPrivacy(next)
    savePrivacySettings(player!.id, next)
    if (patch.showRankingsVfx === false) {
      localStorage.setItem(`pickle.fx.v1.${player!.id}`, 'none')
      window.dispatchEvent(new Event('pickle:fx-change'))
      void db.players.update(player!.id, { equipped_fx: 'none' }).catch(() => {})
      if (supabase && navigator.onLine) {
        void supabase.from('players').update({ equipped_fx: 'none' }).eq('id', player!.id).then(() => {}, () => {})
      }
    }
  }

  async function handleExport() {
    setExportStatus(null)
    const [memberships, allMatches, roster] = await Promise.all([
      db.group_members.where('player_id').equals(player!.id).toArray(),
      db.matches.toArray(),
      db.match_players.where('player_id').equals(player!.id).toArray(),
    ])
    const groupIds = memberships.map((m) => m.group_id)
    const groups = (await db.groups.bulkGet(groupIds)).filter((g): g is NonNullable<typeof g> => !!g)
    const myMatchIds = new Set(roster.map((r) => r.match_id))
    const myMatches = allMatches.filter((m) => myMatchIds.has(m.id))

    const payload = buildPlayerDataExport({
      player: player!,
      privacy,
      groups,
      matches: myMatches,
    })

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = exportFilename(player!.display_name)
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    setExportStatus(`Exported ${payload.summary.completed_matches} matches and ${payload.summary.total_groups} groups.`)
  }

  async function handleClearDeviceAccount() {
    if (confirmText.trim().toUpperCase() !== 'DELETE') return
    setBusy(true)
    try {
      await turnOffAlerts()
      await auth.signOut()
      localStorage.removeItem(`pickle.fx.v1.${player!.id}`)
      localStorage.removeItem(`pickle.privacy.v1.${player!.id}`)
      localStorage.removeItem(`pickle.onboarding.seen.v1.${player!.id}`)
      localStorage.removeItem(`pickle.apptour.seen.v1.${player!.id}`)
      localStorage.removeItem(`pickle.quickstart.dismissed.v1.${player!.id}`)
      await db.players.delete(player!.id).catch(() => {})
      signOut()
      setManageOpen(false)
      navigate('/profiles', { replace: true })
    } finally {
      setBusy(false)
    }
  }

  const enabledCount = [privacy.showOnOverallRankings, privacy.showRankingsVfx, privacy.allowKudos].filter(Boolean).length

  return (
    <section aria-labelledby="privacy-account-title">
      <h3 id="privacy-account-title" className="label mb-2">Privacy &amp; account</h3>
      <List label="Privacy and account">
        <ListRow
          onClick={() => setPrivacyOpen(true)}
          leading={<Eye className="size-5 text-muted" aria-hidden />}
          title="Profile visibility"
          subtitle={`${enabledCount} of 3 visibility options on`}
          chevron
        />
        <ListRow
          onClick={() => void handleExport()}
          leading={<Download className="size-5 text-muted" aria-hidden />}
          title="Export my data"
          subtitle="Download your profile and matches (JSON)"
        />
        <ListRow
          onClick={triggerAppTourReplay}
          leading={<CircleHelp className="size-5 text-muted" aria-hidden />}
          title="Interactive app tutorial"
          subtitle="6-step guided spotlight tour on Home"
          chevron
        />
        <ListRow
          onClick={() => setTourOpen(true)}
          leading={<Sparkles className="size-5 text-muted" aria-hidden />}
          title="Replay welcome tour"
          subtitle="View the 3-step getting started walkthrough"
          chevron
        />
        <ListRow
          onClick={() => {
            setConfirmText('')
            setManageOpen(true)
          }}
          leading={<Shield className="size-5 text-muted" aria-hidden />}
          title="Account recovery & deletion"
          subtitle="PIN reset guide or clear local device data"
          chevron
        />
      </List>
      {exportStatus && (
        <p role="status" className="mt-2 text-xs font-semibold text-accent">
          {exportStatus}
        </p>
      )}

      <OnboardingWalkthrough
        open={tourOpen}
        playerId={player.id}
        onClose={() => setTourOpen(false)}
        onStartInteractiveTour={triggerAppTourReplay}
      />

      <Sheet open={privacyOpen} onClose={() => setPrivacyOpen(false)} title="Profile visibility">
        {privacyOpen && (
          <div className="flex flex-col gap-2.5 pb-2">
            <Switch
              label="Show on Overall Rankings"
              hint="Let players in your groups compare your all-time PickleRank"
              checked={privacy.showOnOverallRankings}
              onChange={(v) => updatePrivacy({ showOnOverallRankings: v })}
            />
            <Switch
              label="Show live VFX on Rankings"
              hint="Turn off to show a clean standard card on leaderboards"
              checked={privacy.showRankingsVfx}
              onChange={(v) => updatePrivacy({ showRankingsVfx: v })}
            />
            <Switch
              label="Allow post-game kudos"
              hint="Let teammates and opponents send skill & sportsmanship kudos"
              checked={privacy.allowKudos}
              onChange={(v) => updatePrivacy({ allowKudos: v })}
            />
            <Button variant="primary" size="md" className="mt-2 w-full" onClick={() => setPrivacyOpen(false)}>
              Done
            </Button>
          </div>
        )}
      </Sheet>

      <Sheet open={manageOpen} onClose={() => setManageOpen(false)} title="Account recovery & deletion">
        <div className="flex flex-col gap-4 pb-2">
          <div className="rounded-2xl border border-line bg-page/60 p-4">
            <p className="flex items-center gap-2 text-sm font-bold">
              <KeyRound className="size-4 text-accent" aria-hidden />
              Forgot your 6-digit PIN?
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              PICKLE stores your PIN as a one-way cryptographic hash so nobody can read it. To recover access, ask any Group Admin to reset your PIN from Admin Tools, or sign in on another device where you are still logged in.
            </p>
          </div>

          <div className="rounded-2xl border border-fault/40 bg-fault/5 p-4">
            <p className="flex items-center gap-2 text-sm font-bold text-fault">
              <Trash2 className="size-4" aria-hidden />
              Remove account from this device
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              This signs you out and wipes your local profile cache, preferences, and onboarding state on this device. Shared group match history stays intact for other players; to remove your cloud profile, ask a Group Admin in Admin Tools.
            </p>
            <label htmlFor="delete-confirm" className="mt-3 block text-xs font-semibold">
              Type DELETE to confirm
            </label>
            <input
              id="delete-confirm"
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="DELETE"
              autoComplete="off"
              className="field mt-1.5 w-full"
            />
            <Button
              variant="quiet"
              size="md"
              className="mt-3 w-full border border-fault/45 text-fault hover:bg-fault/10"
              disabled={busy || confirmText.trim().toUpperCase() !== 'DELETE'}
              onClick={() => void handleClearDeviceAccount()}
            >
              {busy ? 'Clearing…' : 'Clear local account & sign out'}
            </Button>
          </div>
        </div>
      </Sheet>
    </section>
  )
}
