import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/** Screens rebuilt in M9 use the kit's Button, not the old .btn classes. */
const REBUILT = [
  'src/pages/ProfilesPage.tsx', 'src/pages/CreateProfilePage.tsx', 'src/pages/LoginPage.tsx', 'src/pages/AlertsGuidePage.tsx',
  'src/components/TournamentBits.tsx', 'src/pages/NewTournamentPage.tsx', 'src/pages/TournamentPage.tsx',
  'src/pages/GamePage.tsx', 'src/pages/GameFormPage.tsx', 'src/components/GameBits.tsx',
  'src/components/Achievements.tsx',
]

describe('M9 screens use the kit', () => {
  for (const file of REBUILT) {
    it(`${file} has no legacy btn classes`, () => {
      expect(readFileSync(file, 'utf8')).not.toMatch(/\bbtn(-primary|-ghost)?\b/)
    })
  }
})
