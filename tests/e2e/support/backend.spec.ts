import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { cleanupPlayers, createTestPlayer, e2eCreds, isTestPlayerName, remainingPlayers } from './backend'

test('cleanup removes a player even after a failure', async () => {
  test.skip(!e2eCreds(), 'not run — no backend credentials')
  const prefix = `E2E ${Date.now().toString(36)}`
  const id = await createTestPlayer(`${prefix} X`)
  await expect(async () => {
    try {
      throw new Error('forced')
    } finally {
      await cleanupPlayers([id])
    }
  }).rejects.toThrow('forced')
  expect(await remainingPlayers(prefix)).toBe(0)
})

test('check-no-secret fails when the key is in dist', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pickle-dist-'))
  const env = { ...process.env, SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test_value_123' }
  const run = () => execFileSync('node', ['scripts/check-no-secret.mjs', dir], { env, stdio: 'pipe' })
  try {
    writeFileSync(join(dir, 'clean.js'), 'console.log("ok")')
    expect(run).not.toThrow()
    writeFileSync(join(dir, 'leak.js'), 'const k = "sb_secret_test_value_123"')
    expect(run).toThrow()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the stale sweep only matches names the tests create', () => {
  expect(isTestPlayerName('E2E mx9xarq7 A')).toBe(true)
  expect(isTestPlayerName('E2E mx9xarq7 X')).toBe(true)
  expect(isTestPlayerName('E2E Team')).toBe(false)
  expect(isTestPlayerName('E2E mx9xarq7 Mariel')).toBe(false)
  expect(isTestPlayerName('Kean')).toBe(false)
})
