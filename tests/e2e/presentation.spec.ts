import { expect, test, type Page } from '@playwright/test'

/**
 * E2E tests drive the auto-seeded example presentation:
 *  Slide 1 "Introduction": click fadeIn title, click move arrow (2 steps)
 *  Slide 2 "Building blocks": click parallel fade, 1s timer step, click camera zoom (3 steps)
 *  Slide 3 "How it works": three click highlights (3 steps)
 */

async function openApp(page: Page) {
  await page.goto('/')
  // The example presentation auto-seeds on first run; wait for its slides.
  await expect(page.getByTestId('slide-item')).toHaveCount(3, { timeout: 15_000 })
}

async function settled(page: Page) {
  // Inputs during an animation finish it instead of advancing (by design), so
  // tests wait for the engine to go idle before the next navigation input.
  await expect(page.getByTestId('present-overlay')).toHaveAttribute('data-animating', 'false', {
    timeout: 10_000,
  })
}

async function startPresentation(page: Page) {
  await page.getByTestId('present-button').click()
  await expect(page.getByTestId('present-overlay')).toBeVisible()
  await expect(page.getByTestId('hud-slide')).toContainText('1 / 3')
  await settled(page) // entry camera transition
}

async function pressNext(page: Page) {
  await page.keyboard.press('Space')
  await settled(page)
}

test('creates a slide from the current viewport', async ({ page }) => {
  await openApp(page)
  await page.getByTestId('add-slide').click()
  await expect(page.getByTestId('slide-item')).toHaveCount(4)
  // The new slide is selected; it can be renamed inline.
  const name = page.getByTestId('slide-item').nth(3).locator('.slide-name')
  await expect(name).toHaveValue('Slide 4')
})

test('enters presentation mode and hides editor chrome', async ({ page }) => {
  await openApp(page)
  await startPresentation(page)
  await expect(page.getByTestId('slide-navigator')).toHaveCount(0)
  await expect(page.getByTestId('present-hud')).toBeVisible()
  await expect(page.getByTestId('hud-step')).toContainText('step 0 / 2')
})

test('advances steps with Space and slides after completion', async ({ page }) => {
  await openApp(page)
  await startPresentation(page)

  await pressNext(page)
  await expect(page.getByTestId('hud-step')).toContainText('step 1 / 2')
  await pressNext(page)
  await expect(page.getByTestId('hud-step')).toContainText('step 2 / 2')
  // Slide complete: next Space advances to slide 2.
  await pressNext(page)
  await expect(page.getByTestId('hud-slide')).toContainText('2 / 3')
})

test('advances with mouse clicks', async ({ page }) => {
  await openApp(page)
  await startPresentation(page)
  await page.getByTestId('present-overlay').click({ position: { x: 640, y: 360 } })
  await expect(page.getByTestId('hud-step')).toContainText('step 1 / 2')
  await settled(page)
  await page.getByTestId('present-overlay').click({ position: { x: 640, y: 360 } })
  await expect(page.getByTestId('hud-step')).toContainText('step 2 / 2')
})

test('returns to the previous slide with ArrowLeft', async ({ page }) => {
  await openApp(page)
  await startPresentation(page)
  // Play through slide 1 and move to slide 2.
  for (let i = 0; i < 3; i++) await pressNext(page)
  await expect(page.getByTestId('hud-slide')).toContainText('2 / 3')

  await page.keyboard.press('ArrowLeft')
  await expect(page.getByTestId('hud-slide')).toContainText('1 / 3')
  await settled(page)
  // Previous slide arrives fully played.
  await expect(page.getByTestId('hud-step')).toContainText('step 2 / 2')

  // Step-wise back navigation inside the slide.
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByTestId('hud-step')).toContainText('step 1 / 2')
})

test('leaves presentation mode with Escape', async ({ page }) => {
  await openApp(page)
  await startPresentation(page)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('present-overlay')).toHaveCount(0)
  await expect(page.getByTestId('slide-navigator')).toBeVisible()
})

test('runs timer-triggered steps automatically', async ({ page }) => {
  await openApp(page)
  await startPresentation(page)
  for (let i = 0; i < 3; i++) await pressNext(page)
  await expect(page.getByTestId('hud-slide')).toContainText('2 / 3')

  // First click plays the parallel fade-in...
  await page.keyboard.press('Space')
  await expect(page.getByTestId('hud-step')).toContainText('step 1 / 3')
  // ...then the 1s timer step fires on its own.
  await expect(page.getByTestId('hud-step')).toContainText('step 2 / 3', { timeout: 5_000 })
})

test('toggles black and white screens', async ({ page }) => {
  await openApp(page)
  await startPresentation(page)

  await page.keyboard.press('b')
  await expect(page.getByTestId('screen-black')).toBeVisible()
  await page.keyboard.press('b')
  await expect(page.getByTestId('screen-black')).toHaveCount(0)

  await page.keyboard.press('w')
  await expect(page.getByTestId('screen-white')).toBeVisible()
  // Any advance key first dismisses the blank screen instead of advancing.
  await page.keyboard.press('Space')
  await expect(page.getByTestId('screen-white')).toHaveCount(0)
  await expect(page.getByTestId('hud-step')).toContainText('step 0 / 2')
})

test('opens the slide overview with G and jumps to a slide', async ({ page }) => {
  await openApp(page)
  await startPresentation(page)
  await page.keyboard.press('g')
  await expect(page.getByTestId('overview')).toBeVisible()
  await page.getByTestId('overview-slide').nth(2).click()
  await expect(page.getByTestId('overview')).toHaveCount(0)
  await expect(page.getByTestId('hud-slide')).toContainText('3 / 3')
})

test('persists the presentation across reloads', async ({ page }) => {
  await openApp(page)
  await page.getByTestId('title-input').fill('My persisted deck')
  await page.getByTestId('add-slide').click()
  await expect(page.getByTestId('slide-item')).toHaveCount(4)

  await page.reload()
  await expect(page.getByTestId('slide-item')).toHaveCount(4, { timeout: 15_000 })
  await expect(page.getByTestId('title-input')).toHaveValue('My persisted deck')
})

test('Home and End jump to first and last slides', async ({ page }) => {
  await openApp(page)
  await startPresentation(page)
  await page.keyboard.press('End')
  await expect(page.getByTestId('hud-slide')).toContainText('3 / 3')
  await page.keyboard.press('Home')
  await expect(page.getByTestId('hud-slide')).toContainText('1 / 3')
})
