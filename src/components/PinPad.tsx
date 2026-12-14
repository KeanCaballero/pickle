import { Delete } from 'lucide-react'
import { useEffect } from 'react'

interface Props {
  value: string
  onChange: (v: string) => void
  length?: number
  label: string
  error?: boolean
}

/** Masked 6-digit PIN entry with a big on-screen keypad (keyboard works too). */
export function PinPad({ value, onChange, length = 6, label, error }: Props) {
  const press = (d: string) => value.length < length && onChange(value + d)
  const back = () => onChange(value.slice(0, -1))

  // Physical keyboard works anywhere on the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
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
  }, [value, length, onChange])

  return (
    <div className="flex flex-col items-center gap-7">
      <div
        role="status"
        aria-label={`${label}: ${value.length} of ${length} digits entered`}
        className={`flex gap-3 ${error ? 'animate-[shake_300ms]' : ''}`}
      >
        {Array.from({ length }, (_, i) => (
          <span
            key={i}
            className={`size-4 rounded-full border-2 transition-colors ${
              i < value.length
                ? error
                  ? 'border-fault bg-fault'
                  : 'border-accent bg-ball'
                : 'border-line'
            }`}
          />
        ))}
      </div>
      <div className="grid w-full max-w-72 grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <Key key={d} onClick={() => press(d)}>
            {d}
          </Key>
        ))}
        <span />
        <Key onClick={() => press('0')}>0</Key>
        <Key onClick={back} aria-label="Delete last digit">
          <Delete className="size-6" />
        </Key>
      </div>
    </div>
  )
}

function Key(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className="display numeric h-16 rounded-2xl bg-surface text-3xl transition-transform active:scale-95 active:bg-raised"
    />
  )
}
