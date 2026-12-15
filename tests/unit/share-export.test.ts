import { describe, expect, it, vi } from 'vitest'
import { buildAchievementCard } from '../../src/domain/shareCard'
import { shareOrDownloadCard, svgToPngBlob } from '../../src/lib/shareCardExport'

describe('shareCardExport (M15)', () => {
  const card = buildAchievementCard({
    playerName: 'Kean',
    title: 'Shutout',
    description: 'Win 11-0.',
    earnedAt: '2026-12-12T10:00:00.000Z',
  })!

  it('falls back to download when Web Share API is unsupported', async () => {
    const download = vi.fn()
    const res = await shareOrDownloadCard(card, 'portrait', {
      makeBlob: async () => new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }),
      download,
      nav: {},
    })
    expect(res).toEqual({ outcome: 'downloaded' })
    expect(download).toHaveBeenCalledTimes(1)
  })

  it('uses navigator.share when file sharing is supported', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    const download = vi.fn()
    const res = await shareOrDownloadCard(card, 'square', {
      makeBlob: async () => new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }),
      download,
      nav: { canShare: () => true, share },
    })
    expect(res).toEqual({ outcome: 'shared' })
    expect(share).toHaveBeenCalledTimes(1)
    expect(download).not.toHaveBeenCalled()
  })

  it('treats AbortError cancellation gracefully without claiming shared or downloading', async () => {
    const err = Object.assign(new Error('Cancelled'), { name: 'AbortError' })
    const download = vi.fn()
    const res = await shareOrDownloadCard(card, 'portrait', {
      makeBlob: async () => new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }),
      download,
      nav: { canShare: () => true, share: vi.fn().mockRejectedValue(err) },
    })
    expect(res).toEqual({ outcome: 'cancelled' })
    expect(download).not.toHaveBeenCalled()
  })

  it('returns an error result when PNG rasterization fails', async () => {
    const res = await shareOrDownloadCard(card, 'portrait', {
      makeBlob: async () => {
        throw new Error('Canvas failed')
      },
      download: vi.fn(),
      nav: {},
    })
    expect(res).toEqual({ outcome: 'error', message: 'Canvas failed' })
  })

  it('exports svgToPngBlob function', () => {
    expect(typeof svgToPngBlob).toBe('function')
  })
})
