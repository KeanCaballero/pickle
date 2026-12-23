import { AlertCircle, Delete } from 'lucide-react'
import { useEffect } from 'react'

export type PinState = 'idle' | 'verifying' | 'error'

interface Props {
  value: string
  onChange: (v: string) => void
  length?: number
  label: string
  /** verifying: keys are off while the PIN is checked. error: dots turn red and `message` shows. */
  state?: PinState
  message?: string | null
}

/**
 * Masked PIN entry with a big round keypad (the keyboard works too).
 * Dots show progress: filled, the next one ringed, the rest empty. The status
 * line under the dots keeps its height, so the keypad never jumps.
 */
export function PinPad({ value, onChange, length = 6, label, state = 'idle', message }: Props) {
  const busy = state === 'verifying'
  const error = state === 'error'
  const press = (d: string) => !busy && value.length < length && onChange(value + d)
  const back = () => !busy && onChange(value.slice(0, -1))

  // Physical keyboard works anywhere on the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || busy) return
      if (/^\d$/.test(e.key)) {
        e.preventDefault()
        if (value.length < length) onChange(value + e.key)
      } else if (e.key === 'Backspace') {
        e.preventDefault()
        onChange(value.slice(0, -1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [value, length, onChange, busy])

  return (
    <div className="flex flex-col items-center">
      <div
        role="status"
        aria-label={`${label}: ${value.length} of ${length} digits entered`}
        className={`flex items-center gap-3.5 py-1 ${error ? 'animate-[shake_300ms]' : ''}`}
      >
        {Array.from({ length }, (_, i) => {
          const filled = i < value.length
          const next = i === value.length && !busy && !error
          return (
            <span key={i} aria-hidden
              className={`grid size-3.5 place-items-center rounded-full border-2 transition-[background-color,border-color,transform] duration-150 ${
                error ? 'border-fault bg-fault/15'
                  : filled ? 'scale-110 border-accent bg-accent'
                    : next ? 'border-accent'
                      : 'border-line'
              }`}>
              {next && <span className="size-1.5 rounded-full bg-accent" />}
            </span>
          )
        })}
      </div>

      <div className="mt-3 flex min-h-9 items-center justify-center">
        {error && message ? (
          <p key={`err-${message}`} role="alert" className="pk-text-swap inline-flex items-center gap-2 rounded-2xl border border-fault/30 bg-fault/10 px-4 py-1.5 text-[0.8125rem] font-semibold text-fault">
            <AlertCircle className="size-4 shrink-0" aria-hidden /> {message}
          </p>
        ) : busy ? (
          <p key="busy" role="status" className="pk-text-swap inline-flex items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-1.5 text-[0.8125rem] font-semibold">
            <span className="size-3.5 animate-spin rounded-full border-2 border-accent border-t-transparent" aria-hidden /> Checking your PIN…
          </p>
        ) : value.length > 0 ? (
          <p aria-hidden className="numeric text-[0.8125rem] font-semibold text-muted">{value.length} of {length} entered</p>
        ) : (
          <p aria-hidden className="hidden text-[0.8125rem] text-muted md:block">Tap the keys or type on your keyboard</p>
        )}
      </div>

      <div className="mt-3 grid w-fit grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <Key key={d} disabled={busy} onClick={() => press(d)}>{d}</Key>
        ))}
        <span aria-hidden />
        <Key disabled={busy} onClick={() => press('0')}>0</Key>
        <Key disabled={busy} onClick={back} aria-label="Delete last digit" quiet>
          <Delete className="size-6" aria-hidden />
        </Key>
      </div>
    </div>
  )
}

function Key({ quiet, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { quiet?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={`display numeric grid size-[4.25rem] place-items-center rounded-full border border-line text-[1.75rem] leading-none transition-[transform,background-color] duration-100 select-none active:scale-95 disabled:opacity-40 ${
        quiet ? 'hover:bg-surface active:bg-surface' : 'bg-raised hover:bg-surface active:bg-surface'}`}
    />
  )
}
