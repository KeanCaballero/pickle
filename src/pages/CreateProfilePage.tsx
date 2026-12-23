import { Eye, EyeOff } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { auth } from '../app/auth'
import { useSession } from '../app/session'
import { AVATARS } from '../components/Avatar'
import { Button, PageHeader } from '../ui'

export interface ProfileForm {
  name: string
  avatar: string
  pin: string
  confirm: string
}

export function validateProfile(f: ProfileForm): Partial<Record<keyof ProfileForm, string>> {
  const e: Partial<Record<keyof ProfileForm, string>> = {}
  if (!f.name.trim()) e.name = 'Add a display name.'
  else if (f.name.trim().length > 20) e.name = 'Keep it to 20 characters.'
  if (!f.avatar) e.avatar = 'Pick an avatar.'
  if (!/^\d{6}$/.test(f.pin)) e.pin = 'PIN must be exactly 6 digits.'
  if (f.confirm !== f.pin) e.confirm = "PINs don't match."
  return e
}

export function CreateProfilePage() {
  const [form, setForm] = useState<ProfileForm>({ name: '', avatar: '', pin: '', confirm: '' })
  const [errors, setErrors] = useState<ReturnType<typeof validateProfile>>({})
  const [showPin, setShowPin] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const { signIn } = useSession()
  const navigate = useNavigate()

  const set = (k: keyof ProfileForm) => (v: string) => setForm((f) => ({ ...f, [k]: v }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const found = validateProfile(form)
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true)
    setFormError(null)
    const r = await auth.createProfile({ display_name: form.name, avatar: form.avatar, pin: form.pin })
    setBusy(false)
    if (!r.ok) return setFormError(r.error)
    signIn(r.value.id)
    navigate('/home', { replace: true })
  }

  return (
    <div className="mx-auto max-w-md px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-12">
      <PageHeader title="Create your profile" back={{ to: '/profiles', label: 'Profiles' }} />

      <form noValidate onSubmit={submit} className="mt-8 flex flex-col gap-6">
        <Field id="name" label="Display name" error={errors.name}>
          <input id="name" className="field" autoComplete="nickname" maxLength={20} value={form.name} onChange={(e) => set('name')(e.target.value)} />
        </Field>

        <fieldset>
          <legend className="mb-2 font-semibold">Avatar</legend>
          <div className="grid grid-cols-8 gap-2">
            {AVATARS.map((a) => (
              <label key={a} className="cursor-pointer">
                <input type="radio" name="avatar" value={a} checked={form.avatar === a} onChange={() => set('avatar')(a)} className="peer sr-only" />
                <span className={`pressable grid aspect-square place-items-center rounded-xl bg-surface text-2xl transition-colors hover:bg-raised peer-checked:bg-ball peer-focus-visible:outline-3 peer-focus-visible:outline-accent ${form.avatar === a ? 'pk-confirm-pulse' : ''}`}>
                  {a}
                </span>
              </label>
            ))}
          </div>
          {errors.avatar && <p className="mt-2 text-sm text-fault">{errors.avatar}</p>}
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <Field id="pin" label="6-digit PIN" error={errors.pin}>
            <div className="relative">
              <input
                id="pin"
                className="field numeric pr-12 tracking-[0.2em]"
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={6}
                value={form.pin}
                onChange={(e) => set('pin')(e.target.value.replace(/\D/g, ''))}
              />
              <button
                type="button"
                aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                aria-pressed={showPin}
                onClick={() => setShowPin((v) => !v)}
                className="pressable absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-xl text-muted transition-colors hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span key={showPin ? 'hide' : 'show'} className="pk-icon-swap inline-flex">
                  {showPin ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
                </span>
              </button>
            </div>
          </Field>
          <Field id="confirm" label="Confirm PIN" error={errors.confirm}>
            <div className="relative">
              <input
                id="confirm"
                className="field numeric pr-12 tracking-[0.2em]"
                type={showConfirm ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={6}
                value={form.confirm}
                onChange={(e) => set('confirm')(e.target.value.replace(/\D/g, ''))}
              />
              <button
                type="button"
                aria-label={showConfirm ? 'Hide confirm PIN' : 'Show confirm PIN'}
                aria-pressed={showConfirm}
                onClick={() => setShowConfirm((v) => !v)}
                className="pressable absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-xl text-muted transition-colors hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span key={showConfirm ? 'hide' : 'show'} className="pk-icon-swap inline-flex">
                  {showConfirm ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
                </span>
              </button>
            </div>
          </Field>
        </div>

        {formError && (
          <p className="text-sm font-medium text-fault" role="alert">
            {formError}
          </p>
        )}
        <Button type="submit" className="mt-2 w-full" loading={busy} disabled={busy}>
          {busy ? 'Creating…' : 'Create profile'}
        </Button>
      </form>
    </div>
  )
}

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block font-semibold">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1.5 text-sm text-muted">{hint}</p>}
      {error && (
        <p key={error} className="pk-text-swap mt-1.5 text-sm font-medium text-fault" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
