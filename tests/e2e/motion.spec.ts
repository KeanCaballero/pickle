import { expect, test } from '@playwright/test'

test.use({ reducedMotion: 'reduce' })

test('reduced motion: nothing animates on the landing page', async ({ page }) => {
  await page.goto('/')
  const moving = await page.evaluate(() =>
    [...document.querySelectorAll('*')]
      .filter((el) => el.getAnimations().some((a) => a.playState === 'running' && Number(a.effect?.getComputedTiming().duration) > 1))
      .map((el) => `${el.tagName}.${el.className}`.slice(0, 60)),
  )
  expect(moving).toEqual([])
})
