// Vitest stand-in for vite-plugin-pwa's virtual module: no service worker in jsdom.
export function useRegisterSW() {
  const noop = () => {}
  return {
    needRefresh: [false, noop] as [boolean, (v: boolean) => void],
    offlineReady: [false, noop] as [boolean, (v: boolean) => void],
    updateServiceWorker: async () => {},
  }
}
