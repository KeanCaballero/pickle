import { Megaphone, Play, Sparkles, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AnnouncerStyle } from '../domain/announcer'
import { listAvailableVoices, speak, useAnnouncerConfig } from '../lib/speech'
import { Button, Segmented } from '../ui'
import { Sheet } from './Sheet'

const STYLE_DESC: Record<AnnouncerStyle, string> = {
  hype: 'Arena energy for Deuce, Golden Pickle shutouts, hot streaks, and champions.',
  referee: 'Crisp official tournament calls — score, side out, and game point.',
  chill: 'Relaxed, friendly calls for casual open play.',
}

const SAMPLE_LINES: Record<AnnouncerStyle, string> = {
  hype: 'Court 1 is live! 10, 10, 2! Deuce! Win by two!',
  referee: 'Side out. 10, 8, 1. Game point.',
  chill: 'Nice rally! 8, 6, 2. Keep it rolling.',
}

export function AnnouncerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { config, update } = useAnnouncerConfig()
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => listAvailableVoices())

  useEffect(() => {
    if (!open) return
    const refresh = () => setVoices(listAvailableVoices())
    refresh()
    const synth = (globalThis as { speechSynthesis?: SpeechSynthesis }).speechSynthesis
    if (synth && 'addEventListener' in synth) {
      synth.addEventListener('voiceschanged', refresh)
      return () => synth.removeEventListener('voiceschanged', refresh)
    }
  }, [open])

  const testSpeaker = () => {
    speak(SAMPLE_LINES[config.style], {
      style: config.style,
      voiceURI: config.voiceURI,
      rate: config.rate,
      sfx: config.sfx ? 'gamepoint' : null,
      sfxEnabled: config.sfx,
    })
  }

  return (
    <Sheet open={open} onClose={onClose} title="Courtside Announcer">
      <div className="flex flex-col gap-4 pb-2">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-semibold">
              {config.enabled ? <Volume2 className="size-4 text-accent" aria-hidden /> : <VolumeX className="size-4 text-muted" aria-hidden />}
              Voice announcer
            </p>
            <p className="mt-0.5 text-xs text-muted">Speaks scores, courts, and champions on your phone or Bluetooth speaker.</p>
          </div>
          <Button
            variant={config.enabled ? 'primary' : 'quiet'}
            size="md"
            aria-pressed={config.enabled}
            onClick={() => {
              const next = update({ enabled: !config.enabled })
              if (next.enabled) {
                speak('Announcer on', {
                  style: next.style,
                  voiceURI: next.voiceURI,
                  rate: next.rate,
                  sfx: next.sfx ? 'whistle' : null,
                  sfxEnabled: next.sfx,
                })
              }
            }}
          >
            {config.enabled ? 'On' : 'Off'}
          </Button>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-semibold">
              <Sparkles className="size-4 text-accent" aria-hidden />
              Court sound FX
            </p>
            <p className="mt-0.5 text-xs text-muted">Point chimes, side-out tones, referee whistle, and champion fanfare.</p>
          </div>
          <Button
            variant={config.sfx ? 'primary' : 'quiet'}
            size="md"
            aria-pressed={config.sfx}
            onClick={() => update({ sfx: !config.sfx })}
          >
            {config.sfx ? 'On' : 'Off'}
          </Button>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold">Personality</p>
          <Segmented<AnnouncerStyle>
            label="Announcer personality"
            value={config.style}
            onChange={(style) => update({ style })}
            options={[
              ['hype', 'Arena Hype'],
              ['referee', 'Pro Referee'],
              ['chill', 'Chill'],
            ]}
          />
          <p className="mt-1.5 text-xs text-muted">{STYLE_DESC[config.style]}</p>
        </div>

        {voices.length > 0 && (
          <div>
            <label htmlFor="announcer-voice" className="mb-1.5 block text-sm font-semibold">
              Voice
            </label>
            <select
              id="announcer-voice"
              className="field w-full"
              value={config.voiceURI}
              onChange={(e) => update({ voiceURI: e.target.value })}
            >
              <option value="">System default</option>
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <div className="mb-1.5 flex items-center justify-between text-sm">
            <label htmlFor="announcer-rate" className="font-semibold">
              Pace
            </label>
            <span className="numeric text-xs font-semibold text-muted">{config.rate.toFixed(2)}x</span>
          </div>
          <input
            id="announcer-rate"
            type="range"
            min="0.85"
            max="1.25"
            step="0.05"
            value={config.rate}
            onChange={(e) => update({ rate: Number(e.target.value) })}
            className="h-2 w-full cursor-pointer accent-[var(--color-accent)]"
          />
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <Button variant="primary" size="lg" icon={Play} className="flex-1" onClick={testSpeaker}>
            Test on speaker
          </Button>
          <Button variant="quiet" size="lg" icon={Megaphone} onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </Sheet>
  )
}
