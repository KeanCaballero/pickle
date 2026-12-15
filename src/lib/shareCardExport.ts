/**
 * Client-side PNG export and Web Share API helper for PICKLE share cards (M15).
 */
import {
  renderShareCardSvg,
  SHARE_CARD_DIMENSIONS,
  shareCardFilename,
  type ShareCardPayload,
  type ShareCardSize,
} from '../domain/shareCard'

export type ShareOutcome =
  | { outcome: 'downloaded' }
  | { outcome: 'shared' }
  | { outcome: 'cancelled' }
  | { outcome: 'error'; message: string }

export interface ShareNavigator {
  canShare?: (data: ShareData) => boolean
  share?: (data: ShareData) => Promise<void>
}

export async function svgToPngBlob(svg: string, width: number, height: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Could not render card image.'))
      el.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas is unavailable.')
    ctx.drawImage(img, 0, 0, width, height)
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not encode PNG.'))), 'image/png')
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function triggerPngDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export async function downloadShareCard(
  card: ShareCardPayload,
  size: ShareCardSize,
  deps?: { makeBlob?: () => Promise<Blob>; download?: (blob: Blob, filename: string) => void },
): Promise<ShareOutcome> {
  const { width, height } = SHARE_CARD_DIMENSIONS[size]
  const filename = shareCardFilename(card, size)
  try {
    const blob = deps?.makeBlob ? await deps.makeBlob() : await svgToPngBlob(renderShareCardSvg(card, size), width, height)
    ;(deps?.download ?? triggerPngDownload)(blob, filename)
    return { outcome: 'downloaded' }
  } catch (err) {
    return { outcome: 'error', message: err instanceof Error ? err.message : 'Download failed.' }
  }
}

export async function shareOrDownloadCard(
  card: ShareCardPayload,
  size: ShareCardSize,
  deps?: { makeBlob?: () => Promise<Blob>; download?: (blob: Blob, filename: string) => void; nav?: ShareNavigator },
): Promise<ShareOutcome> {
  const { width, height } = SHARE_CARD_DIMENSIONS[size]
  const filename = shareCardFilename(card, size)
  const nav: ShareNavigator = deps?.nav ?? (typeof navigator !== 'undefined' ? navigator : {})
  try {
    const blob = deps?.makeBlob ? await deps.makeBlob() : await svgToPngBlob(renderShareCardSvg(card, size), width, height)
    const file = new File([blob], filename, { type: 'image/png' })
    if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
      try {
        await nav.share({ files: [file], title: 'PICKLE' })
        return { outcome: 'shared' }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return { outcome: 'cancelled' }
        ;(deps?.download ?? triggerPngDownload)(blob, filename)
        return { outcome: 'downloaded' }
      }
    }
    ;(deps?.download ?? triggerPngDownload)(blob, filename)
    return { outcome: 'downloaded' }
  } catch (err) {
    return { outcome: 'error', message: err instanceof Error ? err.message : 'Share failed.' }
  }
}
