import { useLiveQuery } from 'dexie-react-hooks'
import { useParams } from 'react-router-dom'
import { useOverall } from '../app/overallHooks'
import { PlayerOverview } from '../components/PlayerOverview'
import { db } from '../db/schema'
import { PageHeader } from '../ui'

/** Another player's page: the same layout as Me, without the settings. */
export function PlayerProfilePage() {
  const { id = '' } = useParams()
  const local = useLiveQuery(() => db.players.get(id), [id], null)
  const board = useOverall()
  const name = local?.display_name ?? board?.data?.find((e) => e.player.id === id)?.player.display_name ?? 'Player'
  return (
    <div className="pb-6">
      <PageHeader title={name} back={{ to: '/rankings', label: 'Rankings' }} />
      <PlayerOverview key={id} playerId={id} self={false} />
    </div>
  )
}
