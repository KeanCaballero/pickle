import { useLiveQuery } from 'dexie-react-hooks'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useMatch } from 'react-router-dom'
import { FindGroupCard, GroupChoice, useMyGroups } from '../app/groups'
import { timeAgo } from '../app/overallHooks'
import { useSession } from '../app/session'
import { Sheet } from '../components/Sheet'
import { db } from '../db/schema'
import { Button, List, ListRow, PageHeader } from '../ui'

/** My groups (the "Groups" tab), each → its group page, with when its last game was. */
export function PlayersPage({ embedded = false }: { embedded?: boolean }) {
  const open_ = useMatch('/groups/:id')?.params.id
  const groups = useMyGroups()
  const { playerId } = useSession()
  const [open, setOpen] = useState(false)
  const info = useLiveQuery(async () => {
    const out = new Map<string, { members: number; host: boolean; last: string | null }>()
    for (const g of groups ?? []) {
      const [members, matches] = await Promise.all([
        db.group_members.where('group_id').equals(g.id).toArray(),
        db.matches.where('group_id').equals(g.id).toArray(),
      ])
      const last = matches.filter((m) => m.status === 'completed' && m.finished_at).map((m) => m.finished_at!).sort().at(-1) ?? null
      out.set(g.id, { members: members.length, host: members.some((m) => m.player_id === playerId && m.role === 'host'), last })
    }
    return out
  }, [groups, playerId])

  const subtitle = (i: { members: number; host: boolean; last: string | null }) =>
    [i.last ? `Last game ${timeAgo(i.last)}` : 'No games yet', `${i.members} ${i.members === 1 ? 'member' : 'members'}`, ...(i.host ? ['You host'] : [])].join(' · ')

  return (
    <div>
      {/* Beside an open group, that group's name is the page's h1; with none open, this list is the page. */}
      {embedded && open_ ? <h2 className="pt-3 pb-2 text-xl font-semibold">Groups</h2> : <PageHeader title="Groups" />}
      <FindGroupCard />
      {groups && groups.length > 0 && (
        <>
          <List label="Your groups" className="pk-stage-item mt-2">
            {groups.map((g) => {
              const i = info?.get(g.id)
              return <ListRow key={g.id} to={`/groups/${g.id}`} chevron={!embedded} current={embedded && g.id === open_} title={g.name} subtitle={i ? subtitle(i) : ' '} />
            })}
          </List>
          <Button variant="ghost" icon={Plus} className="mt-4 w-full" onClick={() => setOpen(true)}>Join or start a group</Button>
          <Sheet open={open} onClose={() => setOpen(false)} title="Join or start a group">
            {open && <GroupChoice onDone={() => setOpen(false)} />}
          </Sheet>
        </>
      )}
    </div>
  )
}
