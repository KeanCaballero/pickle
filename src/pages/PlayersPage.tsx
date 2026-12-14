import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FindGroupCard, GroupChoice, useMyGroups } from '../app/groups'
import { useSession } from '../app/session'
import { Sheet } from '../components/Sheet'
import { db } from '../db/schema'

/** My groups (the "Groups" tab), each → its group page. */
export function PlayersPage() {
  const groups = useMyGroups()
  const { playerId } = useSession()
  const [open, setOpen] = useState(false)
  const info = useLiveQuery(async () => {
    const out = new Map<string, { members: number; host: boolean }>()
    for (const g of groups ?? []) {
      const members = await db.group_members.where('group_id').equals(g.id).toArray()
      out.set(g.id, { members: members.length, host: members.some((m) => m.player_id === playerId && m.role === 'host') })
    }
    return out
  }, [groups, playerId])

  return (
    <div>
      <h1 className="display text-[1.875rem]">Groups</h1>
      <FindGroupCard />
      {groups && groups.length > 0 && (
        <>
          <ul className="mt-6 flex flex-col gap-2">
            {groups.map((g) => {
              const i = info?.get(g.id)
              return (
                <li key={g.id}>
                  <Link to={`/groups/${g.id}`} className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-4 hover:bg-raised">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-lg font-extrabold">{g.name}</span>
                      {i && (
                        <span className="text-sm text-muted">
                          {i.members} {i.members === 1 ? 'member' : 'members'}{i.host && ' · You host'}
                        </span>
                      )}
                    </span>
                    <ChevronRight className="size-5 text-muted" aria-hidden />
                  </Link>
                </li>
              )
            })}
          </ul>
          <button className="btn btn-ghost mt-4 w-full" onClick={() => setOpen(true)}>
            <Plus className="size-5" aria-hidden /> Join or start a group
          </button>
          <Sheet open={open} onClose={() => setOpen(false)} title="Join or start a group">
            {open && <GroupChoice onDone={() => setOpen(false)} />}
          </Sheet>
        </>
      )}
    </div>
  )
}
