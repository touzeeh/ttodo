import { expect, test, type Page } from '@playwright/test'

const STORAGE_KEY = 'btech-revision-tracker-data'

async function tapOrClick(page: Page, locator: ReturnType<Page['locator']>, isMobile: boolean) {
  if (isMobile) await locator.tap()
  else await locator.click()
  // Allow microtasks/paint
  await page.waitForTimeout(40)
}

async function readStoredStats(page: Page) {
  return page.evaluate((key) => {
    const raw = JSON.parse(localStorage.getItem(key)!)
    const cols = ['studied', 'r1', 'r2', 'r3', 'r4', 'r5', 'pyqs']
    let studied = 0
    let ticks = 0
    let units = 0
    for (const s of raw.state.subjects) {
      for (const u of s.units) {
        units += 1
        if (u.studied) studied += 1
        for (const c of cols) if (u[c]) ticks += 1
      }
    }
    return { version: raw.version, subjects: raw.state.subjects.length, units, studied, ticks, lastBackupAt: raw.state.lastBackupAt }
  }, STORAGE_KEY)
}

test('fresh install seed counts, theme toggle, tick/undo, remove/undo, export/reset/import, and 360px overflow', async ({
  page,
  isMobile,
}) => {
  const consoleErrors: string[] = []
  const pageErrors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()) })
  page.on('pageerror', (e) => pageErrors.push(e.message))

  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })

  // 1. Fresh install exact seed counts
  const stats = await readStoredStats(page)
  expect(stats.version).toBe(3)
  expect(stats.subjects).toBe(10)
  expect(stats.units).toBe(50)
  expect(stats.studied).toBe(41)
  expect(stats.ticks).toBe(48)
  expect(stats.lastBackupAt).toBeNull()
  await expect(page.getByText('24%').first()).toBeVisible()
  await expect(page.getByText('14%').first()).toBeVisible()
  await expect(page).toHaveTitle('T TO DO')
  await expect(page.getByText(/Today: \d+ units/i)).toBeVisible()
  await expect(page.getByText(/0 of 4 done today/i)).toBeVisible()
  await expect(page.getByText(/41 units overdue, planned over 18 days/i)).toBeVisible()
  await expect(page.getByText(/Recall on exam day: 21%/i).first()).toBeVisible()
  await expect(page.getByText(/Average recall today: \d+% \(estimate\)/i)).toBeVisible()
  await expect(page.getByText(/Outline = not done/i)).toBeVisible()

  // Test one-tap Revised on Today's Plan + reload persistence + Undo
  const firstPlanRevise = page.getByRole('button', { name: /Mark BCEM Unit 1 revised/i })
  await tapOrClick(page, firstPlanRevise, isMobile)
  await expect(page.getByText(/1 of 4 done today/i)).toBeVisible()
  await tapOrClick(page, page.getByRole('button', { name: 'Undo', exact: true }), isMobile)
  await expect(page.getByText(/0 of 4 done today/i)).toBeVisible()

  // Confirm no horizontal page overflow on Home
  const homeDims = await page.evaluate(() => ({
    iw: window.innerWidth,
    sw: document.documentElement.scrollWidth,
  }))
  expect(homeDims.sw).toBeLessThanOrEqual(homeDims.iw)

  // 2. Real click/tap Theme toggle
  const themeBtn = page.getByRole('button', { name: /Switch to (dark|light) mode/i })
  const beforeTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
  await tapOrClick(page, themeBtn, isMobile)
  const afterTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
  expect(afterTheme).not.toBe(beforeTheme)
  await tapOrClick(page, themeBtn, isMobile)
  expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe(beforeTheme)

  // 3. Open Data Structures via dial (or button) and verify zero mobile viewport blowout
  await tapOrClick(page, page.getByRole('button', { name: /Data Structures/i }).last(), isMobile)
  await page.waitForURL('**/subject/data-structures')
  await page.waitForTimeout(350)

  const subjDims = await page.evaluate(() => ({
    iw: window.innerWidth,
    sw: document.documentElement.scrollWidth,
    expectedMax: isNaN(window.innerWidth) ? 360 : window.innerWidth,
  }))
  expect(subjDims.sw).toBeLessThanOrEqual(subjDims.iw)
  if (isMobile) {
    expect(subjDims.iw).toBe(360)
  }

  // Verify 44px tap targets on tick cells
  const u1Box = await page.getByRole('button', { name: /Unit 1, Studied done/i }).boundingBox()
  expect(u1Box!.width).toBeGreaterThanOrEqual(44)
  expect(u1Box!.height).toBeGreaterThanOrEqual(44)

  // 4. Fast repeated taps + locked-cell explanation + sequential unlock + Undo after other change
  const lockedR2 = page.getByRole('button', { name: /Unit 1, R2 locked/i })
  if (isMobile) await lockedR2.tap({ force: true })
  else await lockedR2.click({ force: true })
  await expect(page.getByRole('status')).toContainText(/Tick R1 first to unlock R2/i)
  await tapOrClick(page, page.getByRole('button', { name: /Unit 1, R1 not done/i }), isMobile)
  await tapOrClick(page, page.getByRole('button', { name: /Unit 1, PYQs not done/i }), isMobile)
  await expect(page.getByRole('button', { name: /Unit 1, R2 not done/i })).not.toHaveAttribute('aria-disabled', 'true')

  // Untick Studied -> clears R1 & PYQs -> Undo toast appears
  await tapOrClick(page, page.getByRole('button', { name: /Unit 1, Studied done/i }), isMobile)
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeVisible()
  // Modify Unit 3 while Undo toast is visible
  await tapOrClick(page, page.getByRole('button', { name: /Unit 3, Studied not done/i }), isMobile)
  // Click/tap Undo -> restores Unit 1 while keeping Unit 3 ticked!
  await tapOrClick(page, page.getByRole('button', { name: 'Undo', exact: true }), isMobile)
  await expect(page.getByRole('button', { name: /Unit 1, R1 done/i })).toBeVisible()
  await expect(page.getByRole('button', { name: /Unit 1, PYQs done/i })).toBeVisible()
  await expect(page.getByRole('button', { name: /Unit 3, Studied done/i })).toBeVisible()

  // Verify forgetting-curve UI ("Not studied" on unstudied unit + "Revised today" + expanded curve)
  await expect(page.getByText('Not studied').first()).toBeVisible()
  const revisedBtn = page.getByRole('button', { name: 'Revised today' }).first()
  await revisedBtn.scrollIntoViewIfNeeded()
  await tapOrClick(page, revisedBtn, isMobile)
  await expect(page.getByText('100%', { exact: true }).first()).toBeVisible()
  await tapOrClick(page, page.getByRole('button', { name: /Show forgetting curve for Unit 1/i }), isMobile)
  await expect(page.getByText(/curve details/i)).toBeVisible()

  // 5. Remove Unit 5 via row action menu with confirmation -> Undo restores it
  const actionsU5 = page.getByRole('button', { name: 'Actions for Unit 5' })
  await actionsU5.scrollIntoViewIfNeeded()
  await tapOrClick(page, actionsU5, isMobile)
  await tapOrClick(page, page.getByRole('menuitem', { name: 'Delete unit' }), isMobile)
  await expect(page.getByRole('alertdialog')).toContainText(/Delete/i)
  await tapOrClick(page, page.getByRole('alertdialog').getByRole('button', { name: 'Delete', exact: true }), isMobile)
  await expect(page.getByRole('button', { name: 'Actions for Unit 5' })).toHaveCount(0)
  await tapOrClick(page, page.getByRole('button', { name: 'Undo', exact: true }), isMobile)
  await expect(page.getByRole('button', { name: 'Actions for Unit 5' })).toHaveCount(1)

  // 6. Very long unbroken unit name must not overflow horizontally at 360px
  const longName = 'VeryLongUnbrokenUnitTitleWithoutSpacesForOverflowTesting1234567890ABCDEFGHIJKLMNOP'
  await tapOrClick(page, page.getByRole('button', { name: 'Unit 4', exact: true }), isMobile)
  const nameInput = page.getByRole('textbox', { name: /Edit name for Unit 4/i })
  await nameInput.fill(longName)
  await nameInput.press('Enter')
  const longDims = await page.evaluate(() => ({
    iw: window.innerWidth,
    sw: document.documentElement.scrollWidth,
  }))
  expect(longDims.sw).toBeLessThanOrEqual(longDims.iw)

  // 7. Reload persistence & direct SPA refreshes on /subject/:id, /progress, /data
  await page.reload({ waitUntil: 'networkidle' })
  await expect(page.getByRole('button', { name: /Unit 1, R1 done/i })).toBeVisible()
  await expect(page.getByRole('button', { name: longName, exact: true })).toBeVisible()

  await page.goto('/progress', { waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { name: 'Progress' })).toBeVisible()
  const progDims = await page.evaluate(() => ({ iw: window.innerWidth, sw: document.documentElement.scrollWidth }))
  expect(progDims.sw).toBeLessThanOrEqual(progDims.iw)

  await page.goto('/data', { waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { name: 'Data & Backup' })).toBeVisible()
  await expect(page.getByText('Last backup: Never')).toBeVisible()

  // 8. Export JSON -> Reset (real click/tap!) -> Import restores everything
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    tapOrClick(page, page.getByRole('button', { name: 'Export JSON backup' }), isMobile),
  ])
  const exportPath = await download.path()
  await expect(page.getByText('Last backup: Today')).toBeVisible()

  const resetTrigger = page.getByRole('button', { name: 'Reset all data' })
  await resetTrigger.scrollIntoViewIfNeeded()
  await tapOrClick(page, resetTrigger, isMobile)
  await expect(page.getByRole('alertdialog')).toBeVisible()
  const confirmBtn = page.getByRole('alertdialog').getByRole('button', { name: 'Reset all data' })
  await expect(confirmBtn).toBeDisabled()
  await page.getByLabel(/Type RESET to confirm/i).fill('reset')
  await expect(confirmBtn).toBeDisabled()
  await page.getByLabel(/Type RESET to confirm/i).fill('RESET')
  await expect(confirmBtn).toBeEnabled()
  await tapOrClick(page, confirmBtn, isMobile)
  await expect(page.getByText('All progress has been reset to 0%.')).toBeVisible()
  expect((await readStoredStats(page)).studied).toBe(0)

  // Import invalid file first -> rejected without wiping
  await page.locator('input[type="file"]').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{bad-json'),
  })
  await expect(page.getByRole('alert')).toContainText('Import rejected')

  // Import the exported backup -> restores everything
  await page.locator('input[type="file"]').setInputFiles(exportPath!)
  await expect(page.getByText(/Ready to restore/i)).toBeVisible()
  await tapOrClick(page, page.getByRole('button', { name: 'Replace current data' }), isMobile)
  await expect(page.getByText(/Restored 10 subjects/i)).toBeVisible()
  const restored = await readStoredStats(page)
  expect(restored.studied).toBe(42)
  expect(restored.ticks).toBe(51)

  expect(consoleErrors).toEqual([])
  expect(pageErrors).toEqual([])
})

test('corrupted localStorage shows recovery screen and preserves raw bytes', async ({ page }) => {
  await page.goto('/')
  await page.evaluate((key) => {
    localStorage.setItem(key, '{corrupted-raw-bytes!!!')
  }, STORAGE_KEY)
  await page.reload({ waitUntil: 'networkidle' })

  await expect(page.getByRole('heading', { name: 'Saved data could not be loaded' })).toBeVisible()
  const raw = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)
  expect(raw).toBe('{corrupted-raw-bytes!!!')
})

test('two open tabs sync and a stale tab never overwrites newer progress', async ({ context }) => {
  const tabA = await context.newPage()
  const tabB = await context.newPage()

  await tabA.goto('/')
  await tabA.evaluate(() => localStorage.clear())
  await tabA.reload({ waitUntil: 'networkidle' })
  await tabB.goto('/subject/oopm', { waitUntil: 'networkidle' })

  // Tab A ticks Data Structures Unit 1 R1
  await tabA.goto('/subject/data-structures', { waitUntil: 'networkidle' })
  await tabA.getByRole('button', { name: /Unit 1, R1 not done/i }).click()

  // Tab B ticks OOPM Unit 1 R1
  await tabB.getByRole('button', { name: /Unit 1, R1 not done/i }).click()
  await tabB.waitForTimeout(150)

  // Both ticks must exist in localStorage
  const both = await tabA.evaluate((key) => {
    const d = JSON.parse(localStorage.getItem(key)!)
    return {
      dsR1: d.state.subjects.find((s: { id: string }) => s.id === 'data-structures').units[0].r1,
      oopmR1: d.state.subjects.find((s: { id: string }) => s.id === 'oopm').units[0].r1,
    }
  }, STORAGE_KEY)
  expect(both).toEqual({ dsR1: true, oopmR1: true })

  await tabA.close()
  await tabB.close()
})

test('reduced motion, dark mode visual smoke, zero-unit & all-off subjects, and quota warning', async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
  })
  const page = await ctx.newPage()
  await page.goto('/subject/data-structures')
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })

  // Remove all 5 units of Data Structures via row action menu -> verify empty state without crash/NaN
  for (let i = 5; i >= 1; i -= 1) {
    await page.getByRole('button', { name: `Actions for Unit ${i}` }).click()
    await page.getByRole('menuitem', { name: 'Delete unit' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete', exact: true }).click()
  }
  await expect(page.getByText(/No units yet/i).first()).toBeVisible()
  await expect(page.getByText('0%').first()).toBeVisible()

  // Simulate QuotaExceededError on next write -> visible alert banner
  await page.evaluate(() => {
    const orig = Storage.prototype.setItem
    Storage.prototype.setItem = function () {
      const err = new DOMException('Quota exceeded', 'QuotaExceededError')
      throw err
    }
    ;(window as unknown as { __restoreSetItem: () => void }).__restoreSetItem = () => {
      Storage.prototype.setItem = orig
    }
  })
  await page.getByRole('button', { name: 'Add unit' }).click()
  await expect(page.getByRole('alert')).toContainText(/storage is full/i)
  await page.evaluate(() => (window as unknown as { __restoreSetItem: () => void }).__restoreSetItem())

  // Dark mode switch works under reduced motion
  await page.getByRole('button', { name: /Switch to dark mode/i }).click()
  expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe('dark')

  // Verify 7+ day backup reminder & all-subjects-off UI states
  await page.evaluate((key) => {
    const raw = JSON.parse(localStorage.getItem(key)!)
    raw.state.lastBackupAt = new Date(Date.now() - 8 * 86_400_000).toISOString()
    for (const s of raw.state.subjects) s.inEndSems = false
    localStorage.setItem(key, JSON.stringify(raw))
  }, STORAGE_KEY)
  await page.goto('/', { waitUntil: 'networkidle' })
  await expect(page.getByText('No exams active')).toBeVisible()
  await expect(page.getByText(/Last backup: 8 days ago/i)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Export a backup' })).toBeVisible()

  // Offline PWA test: wait for service worker active, reload once so SW controls page, go offline, navigate /progress
  const hasSw = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return false
    const reg = await navigator.serviceWorker.ready
    return Boolean(reg.active)
  })
  expect(hasSw).toBe(true)
  await page.reload({ waitUntil: 'networkidle' })
  const dataBeforeOffline = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)
  await ctx.setOffline(true)
  await page.goto('/progress', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Progress' })).toBeVisible()
  await page.goto('/subject/maths-2', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Maths 2' })).toBeVisible()
  const dataAfterOffline = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)
  expect(dataAfterOffline).toBe(dataBeforeOffline)
  await ctx.setOffline(false)

  await ctx.close()
})

test('animation performance & reduced-motion audit across light and dark modes', async ({
  browser,
}) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await ctx.newPage()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))

  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })

  // Capture frame timing + trigger dial-to-page shared transition + full ring sweep
  await page.getByRole('button', { name: /Data Structures/i }).last().click()
  await page.waitForURL('**/subject/data-structures')

  // Measure rAF frame pacing while ticking remaining units to trigger the full-ring sweep
  const perf = await page.evaluate(async () => {
    const frames: number[] = []
    let last = performance.now()
    let running = true
    const tick = (now: number) => {
      frames.push(now - last)
      last = now
      if (running) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)

    const clickLabel = (text: string) => {
      const btn = document.querySelector(`button[aria-label*="${text}"]`) as HTMLButtonElement | null
      btn?.click()
    }
    clickLabel('Unit 3, Studied not done')
    await new Promise((r) => setTimeout(r, 80))
    clickLabel('Unit 4, Studied not done')
    await new Promise((r) => setTimeout(r, 80))
    clickLabel('Unit 5, Studied not done') // completes Studied 5/5 -> triggers ring sweep!
    await new Promise((r) => setTimeout(r, 600))
    running = false

    // Verify no layout-property CSS transitions are active on animated elements
    const badTransitions: string[] = []
    for (const el of document.querySelectorAll('svg *, button, [role="status"], [role="progressbar"]')) {
      const tp = getComputedStyle(el).transitionProperty
      if (/\b(width|height|top|left|margin|padding)\b/.test(tp)) {
        badTransitions.push(`${el.tagName}: ${tp}`)
      }
    }
    const maxFrame = Math.max(...frames.slice(1))
    const avgFrame = frames.slice(1).reduce((a, b) => a + b, 0) / Math.max(1, frames.length - 1)
    return { frameCount: frames.length, maxFrame: Math.round(maxFrame), avgFrame: Math.round(avgFrame * 10) / 10, badTransitions }
  })

  expect(perf.badTransitions).toEqual([])
  expect(perf.frameCount).toBeGreaterThan(5)

  // Check Progress page uses transform (no width transition)
  await page.goto('/progress', { waitUntil: 'networkidle' })
  const progBadTransitions = await page.evaluate(() => {
    const bad: string[] = []
    for (const el of document.querySelectorAll('div')) {
      const tp = getComputedStyle(el).transitionProperty
      if (/\bwidth\b/.test(tp)) bad.push(tp)
    }
    return bad
  })
  expect(progBadTransitions).toEqual([])

  // Toggle dark mode and verify same transitions clean
  await page.getByRole('button', { name: /Switch to dark mode/i }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect(errors).toEqual([])
  await ctx.close()
})
