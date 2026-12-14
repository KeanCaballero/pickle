import { Users } from 'lucide-react'
import { Outlet } from 'react-router-dom'
import { useWide } from '../lib/useWide'
import { PlayersPage } from '../pages/PlayersPage'
import { EmptyState } from '../ui'

/** Groups on tablets: your groups on the left, the open group on the right. Phones get one page at a time. */
export function GroupsSplit() {
  const wide = useWide()
  // One tree for both widths, so turning a tablet never remounts the open group (and loses its tab).
  return (
    <div className={wide ? 'grid grid-cols-[18rem_minmax(0,1fr)] items-start gap-6' : undefined}>
      {wide ? <div className="sticky top-4"><PlayersPage embedded /></div> : null}
      <div className="min-w-0"><Outlet /></div>
    </div>
  )
}

/** /groups itself: the list on phones; on tablets the list is already beside this, so ask for a pick. */
export function GroupsIndex() {
  const wide = useWide()
  if (!wide) return <PlayersPage />
  return <EmptyState className="mt-16" icon={Users} title="Pick a group" />
}
