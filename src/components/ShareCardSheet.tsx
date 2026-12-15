import { Download, Share2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { renderShareCardSvg, type ShareCardPayload, type ShareCardSize } from '../domain/shareCard'
import { downloadShareCard, shareOrDownloadCard } from '../lib/shareCardExport'
import { Button, Segmented, Sheet } from '../ui'

interface Props {
  card: ShareCardPayload | null
  onClose: () => void
}

/** Preview and export sheet for M15 branded share cards (Portrait 4:5 or Square 1:1). */
export function ShareCardSheet({ card, onClose }: Props) {
  const [size, setSize] = useState<ShareCardSize>('portrait')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const previewSrc = useMemo(() => {
    if (!card) return ''
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderShareCardSvg(card, size))}`
  }, [card, size])

  async function handleDownload() {
    if (!card) return
    setBusy(true)
    setStatus(null)
    const res = await downloadShareCard(card, size)
    setBusy(false)
    if (res.outcome === 'downloaded') setStatus({ kind: 'ok', text: 'PNG downloaded.' })
    else if (res.outcome === 'error') setStatus({ kind: 'err', text: res.message })
  }

  async function handleShare() {
    if (!card) return
    setBusy(true)
    setStatus(null)
    const res = await shareOrDownloadCard(card, size)
    setBusy(false)
    if (res.outcome === 'shared') setStatus({ kind: 'ok', text: 'Shared.' })
    else if (res.outcome === 'downloaded') setStatus({ kind: 'ok', text: 'PNG downloaded.' })
    else if (res.outcome === 'cancelled') setStatus({ kind: 'ok', text: 'Share cancelled.' })
    else setStatus({ kind: 'err', text: res.message })
  }

  return (
    <Sheet open={!!card} onClose={onClose} title="Share card">
      {card && (
        <div className="flex flex-col gap-4">
          <Segmented<ShareCardSize>
            label="Card size"
            value={size}
            onChange={(next) => {
              setSize(next)
              setStatus(null)
            }}
            options={[
              ['portrait', 'Portrait 4:5'],
              ['square', 'Square 1:1'],
            ]}
          />
          <div
            className={`mx-auto w-full max-w-[300px] overflow-hidden rounded-2xl border border-line bg-[#111311] ${
              size === 'portrait' ? 'aspect-[4/5]' : 'aspect-square'
            }`}
          >
            <img src={previewSrc} alt="Share card preview" className="h-full w-full object-contain" />
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" icon={Download} loading={busy} onClick={() => void handleDownload()}>
              Download PNG
            </Button>
            <Button variant="quiet" className="flex-1" icon={Share2} loading={busy} onClick={() => void handleShare()}>
              Share
            </Button>
          </div>
          {status && (
            <p role={status.kind === 'err' ? 'alert' : 'status'} className={`text-center text-sm font-semibold ${status.kind === 'err' ? 'text-fault' : 'text-muted'}`}>
              {status.text}
            </p>
          )}
        </div>
      )}
    </Sheet>
  )
}
