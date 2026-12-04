import { ArrowLeft } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { auth } from '../app/auth'
import { useSession } from '../app/session'
import { AVATARS } from '../components/Avatar'

export interface ProfileForm {
  name: string
  avatar: string
  pin: string
  confirm: string
  joinCode: string
}

export function validateProfile(f: ProfileForm): Partial<Record<keyof ProfileForm, string>> {
  const e: Partial<Record<keyof ProfileForm, string>> = {}
  if (!f.name.trim()) e.name = 'Add a display name.'
  else if (f.name.trim().length > 20) e.name = 'Keep it to 20 characters.'
  if (!f.avatar) e.avatar = 'Pick an avatar.'
  if (!/^\d{6}$/.test(f.pin)) e.pin = 'PIN must be exactly 6 digits.'
  if (f.confirm !== f.pin) e.confirm = "PINs don't match."
  if (!f.joinCode.trim()) e.joinCode = 'Enter the group join code.'
  return e
}

export function CreateProfilePage() {
  const [form, setForm] = useState<ProfileForm>({ name: '', avatar: '', pin: '', confirm: '', joinCode: '' })
  const [errors, setErrors] = useState<ReturnType<typeof validateProfile>>({})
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
    const r = await auth.createProfile({ display_name: form.name, avatar: form.avatar, pin: form.pin, joinCode: form.joinCode })
    setBusy(false)
    if (!r.ok) {
      if (r.field === 'joinCode') setErrors({ joinCode: r.error })
      else setFormError(r.error)
      return
    }
    signIn(r.value.id)
    navigate('/home', { replace: true })
  }

  return (
    <div className="mx-auto max-w-md px-5 pt-5 pb-12">
      <Link to="/profiles" className="inline-flex min-h-11 items-center gap-2 font-semibold text-muted">
        <ArrowLeft className="size-5" aria-hidden /> Profiles
      </Link>
      <h1 className="display mt-6 text-[clamp(3rem,14vw,4.5rem)]">Create your profile</h1>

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
                <span className="grid aspect-square place-items-center rounded-xl bg-surface text-2xl peer-checked:bg-ball peer-focus-visible:outline-3 peer-focus-visible:outline-ball">
                  {a}
                </span>
              </label>
            ))}
          </div>
          {errors.avatar && <p className="mt-2 text-sm text-fault">{errors.avatar}</p>}
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <Field id="pin" label="6-digit PIN" error={errors.pin}>
            <input id="pin" className="field numeric tracking-[0.3em]" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={form.pin} onChange={(e) => set('pin')(e.target.value.replace(/\D/g, ''))} />
          </Field>
          <Field id="confirm" label="Confirm PIN" error={errors.confirm}>
            <input id="confirm" className="field numeric tracking-[0.3em]" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={form.confirm} onChange={(e) => set('confirm')(e.target.value.replace(/\D/g, ''))} />
          </Field>
        </div>

        <Field id="join" label="Group join code" hint="Ask your group admin for the code." error={errors.joinCode}>
          <input id="join" className="field uppercase" autoCapitalize="characters" value={form.joinCode} onChange={(e) => set('joinCode')(e.target.value)} />
        </Field>

        {formError && (
          <p className="text-sm font-medium text-fault" role="alert">
            {formError}
          </p>
        )}
        <button className="btn btn-primary mt-2 w-full" disabled={busy}>
          {busy ? 'Creating…' : 'Create profile'}
        </button>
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
        <p className="mt-1.5 text-sm font-medium text-fault" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
