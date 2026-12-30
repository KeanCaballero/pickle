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

// App-level pages load through several IndexedDB reads; under a full parallel
// run they can take over a second to settle. Wait up to 5s before failing.
import { configure } from '@testing-library/react'
import { afterEach } from 'vitest'
import { clearResourceCaches } from '../src/lib/resourceCache'

configure({ asyncUtilTimeout: 5000 })
afterEach(() => {
  clearResourceCaches()
})
