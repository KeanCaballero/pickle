import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useState } from 'react'
import { db } from '../db/schema'
import { buildInbox, unreadCount, type InboxItem, type InboxState, type TournamentCallItem } from '../domain/inbox'
import { KUDOS_TAGS } from '../domain/kudos'
import { useActivity } from './activity'
import { useMyGroups } from './groups'
import { useKudos } from './kudos'
import { useSession } from './session'
import { useTournaments } from './tournaments'

const TAG_LABEL = new Map(KUDOS_TAGS.map((t) => [t.id, t.label]))

const storageKey = (playerId: string) => `pickle.inbox.v1.${playerId}`
const CHANGE_EVENT = 'pickle:inbox-change'

interface StoredState {
  read: string[]
  dismissed: string[]
}

function loadStored(playerId: string): StoredState {
  if (!playerId) return { read: [], dismissed: [] }
  try {
    const raw = localStorage.getItem(storageKey(playerId))
    if (!raw) return { read: [], dismissed: [] }
    const parsed = JSON.parse(raw) as Partial<StoredState>
    return {
      read: Array.isArray(parsed.read) ? parsed.read : [],
      dismissed: Array.isArray(parsed.dismissed) ? parsed.dismissed : [],
    }
  } catch {
    return { read: [], dismissed: [] }
  }
}

function saveStored(playerId: string, next: StoredState): void {
  if (!playerId) return
  localStorage.setItem(storageKey(playerId), JSON.stringify(next))
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function useInbox() {
  const { playerId } = useSession()
  const me = playerId ?? ''
  const activity = useActivity()
  const groups = useMyGroups()
  const groupIds = groups?.map((g) => g.id)
  const tournaments = useTournaments(groupIds)
  const { records: kudosRecords } = useKudos()

  const live = useLiveQuery(async () => {
    if (!me) return []
    const [matches, myRosters] = await Promise.all([
      db.matches.where('status').anyOf('active', 'paused').toArray(),
      db.match_players.where('player_id').equals(me).toArray(),
    ])
    const mine = new Set(myRosters.map((r) => r.match_id))
    return matches
      .filter((m) => mine.has(m.id) || m.scorer_id === me)
      .map((m) => ({
        id: m.id,
        startedAt: m.started_at,
        groupId: m.group_id,
        scorerId: m.scorer_id,
        paused: m.status === 'paused',
      }))
  }, [me])

  const [stored, setStored] = useState<StoredState>(() => loadStored(me))
  useEffect(() => {
    setStored(loadStored(me))
    const sync = () => setStored(loadStored(me))
    window.addEventListener(CHANGE_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [me])

  const calls: TournamentCallItem[] = []
  if (tournaments && me) {
    for (const t of tournaments) {
      if (t.status !== 'live') continue
      const myTeams = new Set(t.state.teams.filter((tm) => tm.players.includes(me)).map((tm) => tm.id))
      if (myTeams.size === 0) continue
      for (const [fid, called] of Object.entries(t.state.called)) {
        if (!called) continue
        if (myTeams.has(called.a) || myTeams.has(called.b)) {
          calls.push({
            tournamentId: t.id,
            tournamentName: t.state.name,
            groupId: t.groupId,
            fixtureId: fid,
            court: called.court,
            calledAt: t.updatedAt ?? t.state.startsAt,
          })
        }
      }
    }
  }

  const loaded = activity !== undefined && live !== undefined
  const state: InboxState = {
    readIds: new Set(stored.read),
    dismissedIds: new Set(stored.dismissed),
  }
  const receivedKudos = me
    ? kudosRecords
        .filter((r) => r.toId === me)
        .map((r) => ({
          matchId: r.matchId,
          fromId: r.fromId,
          tagLabel: TAG_LABEL.get(r.tagId) ?? r.tagId,
          createdAt: r.createdAt,
        }))
    : []

  const items: InboxItem[] | undefined = loaded
    ? buildInbox({ me, activity, liveMatches: live, tournamentCalls: calls, kudos: receivedKudos }, state)
    : undefined

  const markRead = useCallback(
    (id: string) => {
      if (!me) return
      const cur = loadStored(me)
      if (cur.read.includes(id)) return
      saveStored(me, { ...cur, read: [...cur.read, id] })
    },
    [me],
  )

  const markAllRead = useCallback(() => {
    if (!me || !items) return
    const cur = loadStored(me)
    const merged = [...new Set([...cur.read, ...items.map((i) => i.id)])]
    saveStored(me, { ...cur, read: merged })
  }, [me, items])

  const dismiss = useCallback(
    (id: string) => {
      if (!me) return
      const cur = loadStored(me)
      if (cur.dismissed.includes(id)) return
      saveStored(me, { ...cur, dismissed: [...cur.dismissed, id] })
    },
    [me],
  )

  return {
    items,
    unread: items ? unreadCount(items) : 0,
    markRead,
    markAllRead,
    dismiss,
  }
}
