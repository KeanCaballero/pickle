import {
  Activity,
  Eye,
  EyeOff,
  History,
  KeyRound,
  RefreshCw,
  Search,
  Shield,
  ShieldOff,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useIsAdmin } from '../app/admin'
import {
  adminOps,
  type AdminAuditEntry,
  type AdminGroup,
  type AdminMatch,
  type AdminMatchEvent,
  type AdminOverview,
  type PinLockStatus,
} from '../app/adminOps'
import { auth, type FoundPlayer } from '../app/auth'
import { AVATARS } from '../components/Avatar'
import { isDemoMode } from '../lib/env'
import { Navigate } from 'react-router-dom'
import {
  Avatar,
  Button,
  Card,
  Chip,
  EmptyState,
  PageHeader,
  Segmented,
  Sheet,
  Stat,
  Tabs,
} from '../ui'

type AdminTab = 'players' | 'overview' | 'groups' | 'matches' | 'audit'
type MatchFilter = 'all' | 'active' | 'completed'
type PlayerAction = { kind: 'edit' | 'pin'; player: FoundPlayer }

/** Admins only: player ops, system overview, group moderation, match audit, and QA sandbox. */
export function AdminPage() {
  const admin = useIsAdmin()
  if (admin === undefined) return null
  if (!admin) return <Navigate to="/home" replace />
  return <AdminConsole />
}

function AdminConsole() {
  const [tab, setTab] = useState<AdminTab>('players')
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [overview, setOverview] = useState<AdminOverview | null>(null)
  const [q, setQ] = useState('')
  const [results, setResults] = useState<FoundPlayer[] | null>(null)
  const [pinLocks, setPinLocks] = useState<Record<string, PinLockStatus>>({})
  const [playerAction, setPlayerAction] = useState<PlayerAction | null>(null)

  const [groupQ, setGroupQ] = useState('')
  const [groups, setGroups] = useState<AdminGroup[]>([])
  const [activeGroup, setActiveGroup] = useState<AdminGroup | null>(null)

  const [matchFilter, setMatchFilter] = useState<MatchFilter>('all')
  const [matches, setMatches] = useState<AdminMatch[]>([])
  const [eventsModal, setEventsModal] = useState<{ match: AdminMatch; events: AdminMatchEvent[] } | null>(null)
  const [voidTarget, setVoidTarget] = useState<AdminMatch | null>(null)
  const [voidReason, setVoidReason] = useState('')

  const [auditLogs, setAuditLogs] = useState<AdminAuditEntry[]>([])
  const [confirmRecompute, setConfirmRecompute] = useState(false)
  const [confirmQaReset, setConfirmQaReset] = useState(false)
  const [busy, setBusy] = useState(false)

  const loadOverview = useCallback(async () => {
    const r = await adminOps.overview()
    if (r.ok) setOverview(r.value)
  }, [])

  const loadGroups = useCallback(async (needle = groupQ) => {
    const r = await adminOps.listGroups(needle)
    if (r.ok) {
      setGroups(r.value)
      setActiveGroup((prev) => (prev ? r.value.find((g) => g.id === prev.id) ?? null : null))
    } else setError(r.error)
  }, [groupQ])

  const loadMatches = useCallback(async (filter = matchFilter) => {
    const r = await adminOps.listMatches(filter)
    if (r.ok) setMatches(r.value)
    else setError(r.error)
  }, [matchFilter])

  const loadAudit = useCallback(async () => {
    const r = await adminOps.listAudit()
    if (r.ok) setAuditLogs(r.value)
    else setError(r.error)
  }, [])

  useEffect(() => {
    void loadOverview()
  }, [loadOverview])

  useEffect(() => {
    if (tab === 'overview') void loadOverview()
    else if (tab === 'groups') void loadGroups(groupQ)
    else if (tab === 'matches') void loadMatches(matchFilter)
    else if (tab === 'audit') void loadAudit()
  }, [tab, loadOverview, loadGroups, loadMatches, loadAudit, groupQ, matchFilter])

  useEffect(() => {
    const needle = q.trim()
    if (needle.length < 2) {
      setResults(null)
      return
    }
    let live = true
    const t = setTimeout(async () => {
      const r = await auth.findPlayers(needle)
      if (!live) return
      if (r.ok) {
        setResults(r.value)
        setError(null)
        const ids = r.value.map((p) => p.id)
        if (ids.length) {
          const locks = await adminOps.pinStatus(ids)
          if (live && locks.ok) setPinLocks(locks.value)
        } else {
          setPinLocks({})
        }
      } else {
        setError(r.error)
      }
    }, 200)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [q, notice])

  const adminIds = new Set((overview?.admins ?? []).map((a) => a.player_id))

  async function handleUnlockPin(player: FoundPlayer) {
    setBusy(true)
    const r = await adminOps.unlockPin(player.id)
    setBusy(false)
    if (!r.ok) return setError(r.error)
    setPinLocks((prev) => {
      const next = { ...prev }
      delete next[player.id]
      return next
    })
    setNotice(`Unlocked PIN attempts for ${player.display_name}.`)
    void loadOverview()
  }

  async function handleAddAdmin(player: FoundPlayer) {
    setBusy(true)
    const r = await adminOps.addAdmin(player.id)
    setBusy(false)
    if (!r.ok) return setError(r.error)
    setNotice(`${player.display_name} is now an admin.`)
    void loadOverview()
  }

  async function handleRemoveAdmin(playerId: string, name: string) {
    setBusy(true)
    const r = await adminOps.removeAdmin(playerId)
    setBusy(false)
    if (!r.ok) return setError(r.error)
    setNotice(`Removed admin access from ${name}.`)
    void loadOverview()
  }

  async function handleInspectEvents(match: AdminMatch) {
    setBusy(true)
    const r = await adminOps.matchEvents(match.id)
    setBusy(false)
    if (!r.ok) return setError(r.error)
    setEventsModal({ match, events: r.value })
  }

  async function handleVoidMatch() {
    if (!voidTarget) return
    setBusy(true)
    const r = await adminOps.voidMatch(voidTarget.id, voidReason)
    setBusy(false)
    if (!r.ok) return setError(r.error)
    setVoidTarget(null)
    setVoidReason('')
    setNotice('Match voided and PickleRank recomputed.')
    void loadMatches(matchFilter)
    void loadOverview()
  }

  async function handleRecompute() {
    setBusy(true)
    const r = await adminOps.recomputeRatings()
    setBusy(false)
    setConfirmRecompute(false)
    if (!r.ok) return setError(r.error)
    setNotice('PickleRank recomputed for all players and groups.')
    void loadOverview()
  }

  async function handleQaReset() {
    setBusy(true)
    const r = await adminOps.resetQaSandbox()
    setBusy(false)
    setConfirmQaReset(false)
    if (!r.ok) return setError(r.error)
    setNotice(`QA Sandbox reset (${r.value.matches} matches, code ${r.value.groupCode}).`)
    void loadOverview()
  }

  return (
    <div className="pb-10">
      <PageHeader title="Admin" />
      {isDemoMode && <p className="mb-3 text-sm text-muted">Demo mode: changes apply to this device only.</p>}

      <Tabs
        label="Admin sections"
        idPrefix="admin-tab"
        value={tab}
        onChange={(next) => {
          setError(null)
          setTab(next as AdminTab)
        }}
        tabs={[
          { id: 'players', label: 'Players' },
          { id: 'overview', label: 'Overview' },
          { id: 'groups', label: 'Groups' },
          { id: 'matches', label: 'Matches' },
          { id: 'audit', label: 'Audit' },
        ]}
      />

      {notice && (
        <p key={notice} role="status" className="pk-text-swap mt-4 rounded-xl bg-ball/20 px-4 py-3 text-sm font-semibold">
          {notice}
        </p>
      )}
      {error && (
        <p key={error} role="alert" className="pk-text-swap mt-4 rounded-xl bg-fault/15 px-4 py-3 text-sm font-semibold text-fault">
          {error}
        </p>
      )}

      {tab === 'players' && (
        <div role="tabpanel" id="admin-tab-panel-players" aria-labelledby="admin-tab-players" className="pk-stage-item mt-4">
          <div className="relative flex items-center gap-3 rounded-2xl bg-surface px-4 shadow-[var(--pk-shadow)]">
            <Search className="size-5 shrink-0 text-muted" aria-hidden />
            <input
              className="min-h-14 flex-1 bg-transparent pr-8 outline-none"
              placeholder="Search players"
              aria-label="Search players"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <button
              type="button"
              aria-label="Clear player search"
              tabIndex={q.length > 0 ? 0 : -1}
              onClick={() => setQ('')}
              className={`pressable absolute right-2 grid size-10 place-items-center rounded-full text-muted transition-[opacity,transform,background-color] duration-150 ease-snap hover:bg-raised hover:text-text ${
                q.length > 0 ? 'scale-100 opacity-100' : 'pointer-events-none scale-90 opacity-0'
              }`}
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
          {results && results.length === 0 && (
            <p className="mt-4 text-sm text-muted">No players match “{q.trim()}”.</p>
          )}
          <ul className="mt-4 flex flex-col gap-2">
            {results?.map((p) => {
              const lock = pinLocks[p.id]
              const isPlayerAdmin = adminIds.has(p.id)
              return (
                <li key={p.id}>
                  <Card className="p-3.5">
                    <div className="flex items-center gap-3">
                      <Avatar avatar={p.avatar} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate font-bold">{p.display_name}</p>
                          {isPlayerAdmin && <Chip tone="win">Admin</Chip>}
                          {lock?.is_locked && <Chip tone="live">PIN locked</Chip>}
                          {!lock?.is_locked && lock && lock.failures > 0 && (
                            <Chip tone="neutral">{lock.failures} wrong PINs</Chip>
                          )}
                        </div>
                        <p className="truncate text-xs text-muted">{p.groups.length ? p.groups.join(', ') : 'No group yet'}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button variant="ghost" size="md" to={`/players/${p.id}`}>
                        Profile
                      </Button>
                      <Button variant="ghost" size="md" onClick={() => setPlayerAction({ kind: 'edit', player: p })}>
                        Edit {p.display_name}
                      </Button>
                      <Button variant="ghost" size="md" onClick={() => setPlayerAction({ kind: 'pin', player: p })}>
                        Reset PIN
                      </Button>
                      {lock && (lock.is_locked || lock.failures > 0) && (
                        <Button variant="quiet" size="md" icon={Unlock} disabled={busy} onClick={() => void handleUnlockPin(p)}>
                          Unlock PIN
                        </Button>
                      )}
                      {!isPlayerAdmin && (
                        <Button variant="quiet" size="md" icon={Shield} disabled={busy} onClick={() => void handleAddAdmin(p)}>
                          Make admin
                        </Button>
                      )}
                    </div>
                  </Card>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {tab === 'overview' && (
        <div role="tabpanel" id="admin-tab-panel-overview" aria-labelledby="admin-tab-overview" className="pk-stage-item mt-4 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Stat label="Players" value={overview?.players ?? '—'} />
            <Stat label="Groups" value={overview?.groups ?? '—'} />
            <Stat label="Matches (7d)" value={overview?.matchesLast7d ?? '—'} />
            <Stat label="Locked PINs" value={overview?.lockedPins ?? '—'} sub={`${overview?.pushSubscriptions ?? 0} push devices`} />
          </div>

          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold">Ratings &amp; sync</h2>
                <p className="text-xs text-muted">
                  Last run: {overview?.lastRatingRun ? new Date(overview.lastRatingRun).toLocaleString() : 'Not recorded yet'}
                </p>
              </div>
              <Button variant="quiet" size="md" icon={RefreshCw} onClick={() => setConfirmRecompute(true)}>
                Recompute PickleRank
              </Button>
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="mb-2 text-base font-bold">Admins ({overview?.admins.length ?? 0})</h2>
            <ul className="flex flex-col gap-2">
              {(overview?.admins ?? []).map((a) => (
                <li key={a.player_id} className="flex items-center justify-between gap-3 rounded-xl bg-raised/70 px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar avatar={a.avatar} size="sm" />
                    <span className="truncate font-semibold">{a.display_name}</span>
                  </div>
                  <Button
                    variant="danger"
                    size="md"
                    icon={ShieldOff}
                    disabled={busy}
                    onClick={() => void handleRemoveAdmin(a.player_id, a.display_name)}
                  >
                    Remove admin
                  </Button>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold">QA Sandbox</h2>
                <p className="text-xs text-muted">Resets only the QA Demo accounts and QA Sandbox Crew matches.</p>
              </div>
              <Button variant="quiet" size="md" onClick={() => setConfirmQaReset(true)}>
                Reset QA Demo
              </Button>
            </div>
          </Card>
        </div>
      )}

      {tab === 'groups' && (
        <div role="tabpanel" id="admin-tab-panel-groups" aria-labelledby="admin-tab-groups" className="pk-stage-item mt-4">
          <div className="relative flex items-center gap-3 rounded-2xl bg-surface px-4 shadow-[var(--pk-shadow)]">
            <Users className="size-5 shrink-0 text-muted" aria-hidden />
            <input
              className="min-h-14 flex-1 bg-transparent pr-8 outline-none"
              placeholder="Filter groups or codes"
              aria-label="Search groups"
              value={groupQ}
              onChange={(e) => setGroupQ(e.target.value)}
            />
            <button
              type="button"
              aria-label="Clear group search"
              tabIndex={groupQ.length > 0 ? 0 : -1}
              onClick={() => setGroupQ('')}
              className={`pressable absolute right-2 grid size-10 place-items-center rounded-full text-muted transition-[opacity,transform,background-color] duration-150 ease-snap hover:bg-raised hover:text-text ${
                groupQ.length > 0 ? 'scale-100 opacity-100' : 'pointer-events-none scale-90 opacity-0'
              }`}
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>

          {groups.length === 0 ? (
            <EmptyState className="mt-4" icon={Users} title="No groups found." />
          ) : (
            <ul className="mt-4 flex flex-col gap-2">
              {groups.map((g) => (
                <li key={g.id}>
                  <Card className="flex items-center justify-between gap-3 p-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{g.name}</p>
                      <p className="numeric text-xs text-muted">
                        {g.members.length} members{g.code ? ` · Code ${g.code}` : ''}
                      </p>
                    </div>
                    <Button variant="quiet" size="md" onClick={() => setActiveGroup(g)}>
                      Manage
                    </Button>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === 'matches' && (
        <div role="tabpanel" id="admin-tab-panel-matches" aria-labelledby="admin-tab-matches" className="pk-stage-item mt-4 flex flex-col gap-3">
          <Segmented<MatchFilter>
            label="Filter matches"
            value={matchFilter}
            onChange={setMatchFilter}
            options={[
              ['all', 'All'],
              ['active', 'Live'],
              ['completed', 'Completed'],
            ]}
          />

          {matches.length === 0 ? (
            <EmptyState icon={Activity} title="No matches in this filter." />
          ) : (
            <ul className="flex flex-col gap-2">
              {matches.map((m) => {
                const aNames = m.roster.filter((r) => r.team === 'A').map((r) => r.display_name).join(' & ') || 'Team A'
                const bNames = m.roster.filter((r) => r.team === 'B').map((r) => r.display_name).join(' & ') || 'Team B'
                return (
                  <li key={m.id}>
                    <Card className="p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-bold">
                            {aNames} vs {bNames}
                          </p>
                          <p className="numeric text-xs text-muted">
                            {m.score_a}–{m.score_b} · {m.format} · {m.group_name} · {m.event_count} events
                          </p>
                        </div>
                        <Chip tone={m.status === 'active' ? 'live' : 'neutral'}>{m.status}</Chip>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button variant="quiet" size="md" icon={History} disabled={busy} onClick={() => void handleInspectEvents(m)}>
                          Events
                        </Button>
                        <Button variant="danger" size="md" icon={Trash2} disabled={busy} onClick={() => setVoidTarget(m)}>
                          Void match
                        </Button>
                      </div>
                    </Card>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div role="tabpanel" id="admin-tab-panel-audit" aria-labelledby="admin-tab-audit" className="pk-stage-item mt-4">
          {auditLogs.length === 0 ? (
            <EmptyState icon={History} title="No admin actions logged yet." />
          ) : (
            <ul className="flex flex-col gap-2">
              {auditLogs.map((entry) => (
                <li key={entry.id}>
                  <Card className="flex items-center justify-between gap-3 p-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar avatar={entry.admin_avatar} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">
                          {entry.admin_name} · {entry.action}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {entry.target_type}
                          {entry.target_id ? ` (${entry.target_id.slice(0, 8)})` : ''} · {new Date(entry.created_at).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {playerAction?.kind === 'edit' && (
        <EditSheet
          player={playerAction.player}
          onClose={() => setPlayerAction(null)}
          onDone={(name) => {
            setPlayerAction(null)
            setNotice(`Saved ${name}.`)
          }}
        />
      )}

      {playerAction?.kind === 'pin' && (
        <PinSheet
          player={playerAction.player}
          onClose={() => setPlayerAction(null)}
          onDone={() => {
            setPlayerAction(null)
            setNotice(`New PIN set for ${playerAction.player.display_name}. Tell them in person.`)
          }}
        />
      )}

      {activeGroup && (
        <GroupSheet
          group={activeGroup}
          onClose={() => setActiveGroup(null)}
          onUpdated={(msg) => {
            setNotice(msg)
            void loadGroups(groupQ)
          }}
          onError={setError}
        />
      )}

      {eventsModal && (
        <Sheet open onClose={() => setEventsModal(null)} title="Match sync events">
          <div className="flex flex-col gap-2">
            <p className="text-xs text-muted">
              {eventsModal.events.length} events for match {eventsModal.match.id.slice(0, 8)}
            </p>
            {eventsModal.events.length === 0 ? (
              <p className="text-sm text-muted">No raw events stored.</p>
            ) : (
              <ul className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto pr-0.5">
                {eventsModal.events.map((ev) => (
                  <li key={ev.event_id} className="rounded-xl bg-surface p-2.5 text-xs">
                    <div className="flex items-center justify-between font-bold">
                      <span>#{ev.seq} · {ev.type}</span>
                      <span className="text-muted">{new Date(ev.created_at).toLocaleTimeString()}</span>
                    </div>
                    <p className="mt-0.5 truncate text-muted">Device: {ev.device_id}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Sheet>
      )}

      {voidTarget && (
        <Sheet open onClose={() => setVoidTarget(null)} title="Void this match?">
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted">
              This removes the match ({voidTarget.score_a}–{voidTarget.score_b}) and rebuilds PickleRank for all players.
            </p>
            <div>
              <label htmlFor="void-reason" className="label mb-1 block">Reason (optional)</label>
              <input
                id="void-reason"
                className="field w-full"
                placeholder="Duplicate or test entry"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button variant="quiet" className="flex-1" onClick={() => setVoidTarget(null)}>Cancel</Button>
              <Button variant="danger" className="flex-1" loading={busy} onClick={() => void handleVoidMatch()}>
                Void match
              </Button>
            </div>
          </div>
        </Sheet>
      )}

      {confirmRecompute && (
        <Sheet open onClose={() => setConfirmRecompute(false)} title="Recompute PickleRank?">
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted">Replays all completed matches and updates overall and group rankings.</p>
            <div className="flex gap-2">
              <Button variant="quiet" className="flex-1" onClick={() => setConfirmRecompute(false)}>Cancel</Button>
              <Button className="flex-1" loading={busy} onClick={() => void handleRecompute()}>Recompute</Button>
            </div>
          </div>
        </Sheet>
      )}

      {confirmQaReset && (
        <Sheet open onClose={() => setConfirmQaReset(false)} title="Reset QA Sandbox?">
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted">Resets QA Demo (PIN 246810) and QA Sandbox Crew matches without touching real players.</p>
            <div className="flex gap-2">
              <Button variant="quiet" className="flex-1" onClick={() => setConfirmQaReset(false)}>Cancel</Button>
              <Button className="flex-1" loading={busy} onClick={() => void handleQaReset()}>Reset QA Demo</Button>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  )
}

function GroupSheet({
  group,
  onClose,
  onUpdated,
  onError,
}: {
  group: AdminGroup
  onClose: () => void
  onUpdated: (msg: string) => void
  onError: (msg: string) => void
}) {
  const [name, setName] = useState(group.name)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setName(group.name)
  }, [group.id, group.name])

  async function rename() {
    setBusy(true)
    const r = await adminOps.renameGroup(group.id, name)
    setBusy(false)
    if (!r.ok) return onError(r.error)
    onUpdated(`Renamed group to ${name.trim()}.`)
  }

  async function resetCode() {
    setBusy(true)
    const r = await adminOps.resetGroupCode(group.id)
    setBusy(false)
    if (!r.ok) return onError(r.error)
    onUpdated(`New code for ${group.name}: ${r.value}`)
  }

  async function makeHost(playerId: string, displayName: string) {
    setBusy(true)
    const r = await adminOps.makeGroupHost(group.id, playerId)
    setBusy(false)
    if (!r.ok) return onError(r.error)
    onUpdated(`${displayName} is now a host in ${group.name}.`)
  }

  async function removeMember(playerId: string, displayName: string) {
    setBusy(true)
    const r = await adminOps.removeGroupMember(group.id, playerId)
    setBusy(false)
    if (!r.ok) return onError(r.error)
    onUpdated(`Removed ${displayName} from ${group.name}.`)
  }

  return (
    <Sheet open onClose={onClose} title={`Manage ${group.name}`}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between rounded-xl bg-surface p-3">
          <div>
            <p className="text-xs font-semibold text-muted">Join code</p>
            <p className="numeric text-lg font-bold">{group.code ?? 'None'}</p>
          </div>
          <Button variant="quiet" size="md" icon={KeyRound} disabled={busy} onClick={() => void resetCode()}>
            Reset code
          </Button>
        </div>

        <div className="flex gap-2">
          <input
            aria-label="Group name"
            className="field flex-1"
            maxLength={30}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button variant="quiet" size="md" disabled={busy} onClick={() => void rename()}>
            Rename
          </Button>
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold text-muted">Members ({group.members.length})</p>
          <ul className="flex max-h-[36vh] flex-col gap-2 overflow-y-auto pr-0.5">
            {group.members.map((m) => (
              <li key={m.player_id} className="flex items-center justify-between gap-2 rounded-xl bg-surface p-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <Avatar avatar={m.avatar} size="sm" />
                  <span className="truncate text-sm font-semibold">{m.display_name}</span>
                  {m.role === 'host' && <Chip tone="win">Host</Chip>}
                </div>
                <div className="flex shrink-0 gap-1.5">
                  {m.role !== 'host' && (
                    <Button variant="quiet" size="md" disabled={busy} onClick={() => void makeHost(m.player_id, m.display_name)}>
                      Make host
                    </Button>
                  )}
                  <Button variant="danger" size="md" disabled={busy} onClick={() => void removeMember(m.player_id, m.display_name)}>
                    Remove
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Sheet>
  )
}

function EditSheet({ player, onClose, onDone }: { player: FoundPlayer; onClose: () => void; onDone: (name: string) => void }) {
  const [name, setName] = useState(player.display_name)
  const [avatar, setAvatar] = useState(player.avatar)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function save() {
    const trimmed = name.trim()
    if (!trimmed || trimmed.length > 20) return setError('Names are 1 to 20 characters.')
    setBusy(true)
    const r = await auth.editPlayer(player.id, { display_name: trimmed, avatar })
    setBusy(false)
    if (r.ok) onDone(trimmed)
    else setError(r.error)
  }
  return (
    <Sheet open onClose={onClose} title={`Edit ${player.display_name}`}>
      <label className="label" htmlFor="admin-name">Display name</label>
      <input id="admin-name" className="field mt-2 w-full" maxLength={20} value={name} onChange={(e) => setName(e.target.value)} />
      <fieldset className="mt-4">
        <legend className="label">Avatar</legend>
        <div className="mt-2 grid grid-cols-8 gap-1">
          {AVATARS.map((a) => (
            <button
              key={a}
              type="button"
              aria-label={a}
              aria-pressed={avatar === a}
              onClick={() => setAvatar(a)}
              className={`pressable grid aspect-square place-items-center rounded-xl text-2xl ${avatar === a ? 'pk-confirm-pulse bg-ball' : 'bg-surface hover:bg-raised'}`}
            >
              {a}
            </button>
          ))}
        </div>
      </fieldset>
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-live">{error}</p>}
      <Button className="mt-5 w-full" loading={busy} onClick={() => void save()}>Save</Button>
    </Sheet>
  )
}

function PinSheet({ player, onClose, onDone }: { player: FoundPlayer; onClose: () => void; onDone: () => void }) {
  const [pin, setPin] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPin, setShowPin] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function save() {
    if (!/^\d{6}$/.test(pin)) return setError('A PIN is 6 digits.')
    if (pin !== confirm) return setError("The PINs don't match.")
    setBusy(true)
    const r = await auth.resetPin(player.id, pin)
    setBusy(false)
    if (r.ok) onDone()
    else setError(r.error)
  }
  const digits = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => set(e.target.value.replace(/\D/g, '').slice(0, 6))
  return (
    <Sheet open onClose={onClose} title={`Reset ${player.display_name}'s PIN`}>
      <p className="text-sm text-muted">Only the PIN changes. Their matches and PickleRank stay.</p>
      <label className="label mt-4 block" htmlFor="admin-pin">New PIN</label>
      <div className="relative mt-2">
        <input id="admin-pin" className="field numeric w-full pr-12 tracking-[0.2em]" type={showPin ? 'text' : 'password'} inputMode="numeric" autoComplete="new-password" value={pin} onChange={digits(setPin)} />
        <button
          type="button"
          aria-label={showPin ? 'Hide new PIN' : 'Show new PIN'}
          aria-pressed={showPin}
          onClick={() => setShowPin((v) => !v)}
          className="pressable absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-xl text-muted transition-colors hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
        >
          <span key={showPin ? 'hide' : 'show'} className="pk-icon-swap inline-flex">
            {showPin ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
          </span>
        </button>
      </div>
      <label className="label mt-4 block" htmlFor="admin-pin2">Confirm new PIN</label>
      <div className="relative mt-2">
        <input id="admin-pin2" className="field numeric w-full pr-12 tracking-[0.2em]" type={showConfirm ? 'text' : 'password'} inputMode="numeric" autoComplete="new-password" value={confirm} onChange={digits(setConfirm)} />
        <button
          type="button"
          aria-label={showConfirm ? 'Hide confirm new PIN' : 'Show confirm new PIN'}
          aria-pressed={showConfirm}
          onClick={() => setShowConfirm((v) => !v)}
          className="pressable absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-xl text-muted transition-colors hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
        >
          <span key={showConfirm ? 'hide' : 'show'} className="pk-icon-swap inline-flex">
            {showConfirm ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
          </span>
        </button>
      </div>
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-live">{error}</p>}
      <Button className="mt-5 w-full" loading={busy} onClick={() => void save()}>Set new PIN</Button>
    </Sheet>
  )
}
