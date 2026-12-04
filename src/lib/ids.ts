export const uuid = (): string => crypto.randomUUID()

const DEVICE_KEY = 'pickle.device_id'
/** Stable per-browser id stamped on every event. */
export function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY)
    if (!id) {
      id = uuid()
      localStorage.setItem(DEVICE_KEY, id)
    }
    return id
  } catch {
    return 'unknown-device'
  }
}
