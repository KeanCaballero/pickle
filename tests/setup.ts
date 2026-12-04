import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'

// jsdom has no <dialog> implementation; emulate open/close via the attribute.
const proto = HTMLElement.prototype as HTMLElement & { showModal?: () => void; close?: () => void }
proto.showModal ??= function (this: HTMLElement) {
  this.setAttribute('open', '')
}
proto.close ??= function (this: HTMLElement) {
  this.removeAttribute('open')
  this.dispatchEvent(new Event('close'))
}
Object.defineProperty(HTMLElement.prototype, 'open', {
  configurable: true,
  get(this: HTMLElement) {
    return this.hasAttribute('open')
  },
})
