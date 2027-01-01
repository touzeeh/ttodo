import { expect, test, type Page } from '@playwright/test'

const STORAGE_KEY = 'btech-revision-tracker-data'

async function tapOrClick(page: Page, locator: ReturnType<Page['locator']>, isMobile: boolean) {
  if (isMobile) await locator.tap()
  else await locator.click()
  await page.waitForTimeout(45)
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
    return {
      version: raw.version,
      subjects: raw.state.subjects.length,
      units,
      studied,
      ticks,
      lastBackupAt: raw.state.lastBackupAt,
    }
  }, STORAGE_KEY)
}

test('fresh install, Today next-step + Undo, Subject table/phone blocks, export/reset/import, and 360px zero overflow', async ({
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

  // 1. Seed counts + clean UI assertions
  const stats = await readStoredStats(page)
  expect(stats.version).toBe(4)
  expect(stats.subjects).toBe(10)
  expect(stats.units).toBe(50)
  expect(stats.studied).toBe(41)
  expect(stats.ticks).toBe(48)
  expect(stats.lastBackupAt).toBeNull()

  await expect(page).toHaveTitle('T TO DO')
  await expect(page.getByLabel('16%').first()).toBeVisible()
  await expect(page.getByText(/41\/50/)).toBeVisible()
  // Redundant Today section removed in favor of the unified Revise queue drawer
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: /Semester 3/i })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Semester 2/i })).toBeVisible()
  await expect(page.getByText(/rev\/day/i)).toBeVisible()
  // Dexter dark HUD theme: no light/dark mode toggle in header
  await expect(page.getByRole('button', { name: /open command palette/i })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /mute sound effects/i })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /switch to dark mode/i })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /switch to light mode/i })).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  if (isMobile) {
    await expect(page.getByRole('button', { name: 'Open navigation menu' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
  } else {
    await expect(page.getByRole('button', { name: 'Progress', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
  }
  // Command palette still opens cleanly via Ctrl+K keyboard shortcut
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Command palette' })).toHaveCount(0)
  await expect(page.getByText(/mastery|Completion by stage/i)).toHaveCount(0)

  // Verify unified Revise queue drawer works with Revise Done + Undo on both desktop and mobile
  await tapOrClick(page, page.getByRole('button', { name: /Revise queue/i }), isMobile)
  const drawer = page.getByRole('dialog', { name: 'Revise queue' })
  await expect(drawer).toBeVisible()
  await tapOrClick(page, drawer.locator('li').first().getByRole('button', { name: /Revise Done/i }), isMobile)
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeVisible({ timeout: 3000 })
  expect((await readStoredStats(page)).ticks).toBe(49)
  await tapOrClick(page, page.getByRole('button', { name: 'Undo', exact: true }), isMobile)
  expect((await readStoredStats(page)).ticks).toBe(48)
  await tapOrClick(page, drawer.getByRole('button', { name: 'Close revise queue' }), isMobile)

  // Verify Home has zero horizontal overflow
  const homeDims = await page.evaluate(() => ({
    iw: window.innerWidth,
    sw: document.documentElement.scrollWidth,
  }))
  expect(homeDims.sw).toBeLessThanOrEqual(homeDims.iw)

  // 2. Open Data Structures picture card
  await tapOrClick(page, page.getByRole('button', { name: /Data Structures/i }).last(), isMobile)
  await page.waitForURL('**/subject/data-structures')
  await page.waitForTimeout(320)

  const subjDims = await page.evaluate(() => ({
    iw: window.innerWidth,
    sw: document.documentElement.scrollWidth,
  }))
  expect(subjDims.sw).toBeLessThanOrEqual(subjDims.iw)
  if (isMobile) {
    expect(subjDims.iw).toBe(360)
  }

  // Verify 44px tap targets on tick cells
  const u1Box = await page.getByRole('button', { name: /Unit 1, Studied done/i }).boundingBox()
  expect(u1Box!.width).toBeGreaterThanOrEqual(44)
  expect(u1Box!.height).toBeGreaterThanOrEqual(44)

  // 3. Locked cell hint + sequential unlock + cascade Undo after another edit
  const lockedR2 = page.getByRole('button', { name: /Unit 1, R2 locked/i })
  if (isMobile) await lockedR2.tap({ force: true })
  else await lockedR2.click({ force: true })
  await expect(page.getByRole('status')).toContainText(/Tick R1 first to unlock R2/i)

  await tapOrClick(page, page.getByRole('button', { name: /Unit 1, R1 not done/i }), isMobile)
  await expect(page.getByRole('button', { name: /Unit 1, R2 not done/i })).not.toHaveAttribute('aria-disabled', 'true')
  // PYQs section removed from every subject UI
  await expect(page.getByRole('button', { name: /PYQs/i })).toHaveCount(0)

  await tapOrClick(page, page.getByRole('button', { name: /Unit 1, Studied done/i }), isMobile)
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeVisible()
  await tapOrClick(page, page.getByRole('button', { name: /Unit 3, Studied not done/i }), isMobile)
  await tapOrClick(page, page.getByRole('button', { name: 'Undo', exact: true }), isMobile)
  await expect(page.getByRole('button', { name: /Unit 1, R1 done/i })).toBeVisible()
  await expect(page.getByRole('button', { name: /Unit 3, Studied done/i })).toBeVisible()

  // Automatic Status badges appear (no manual radio group)
  await expect(page.getByRole('radiogroup')).toHaveCount(0)
  await expect(page.getByText('OK', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Not started', { exact: true }).first()).toBeVisible()

  // 4. Delete Unit 5 via row action menu with confirmation -> Undo restores it
  const actionsU5 = page.getByRole('button', { name: 'Actions for Unit 5' })
  await actionsU5.scrollIntoViewIfNeeded()
  await tapOrClick(page, actionsU5, isMobile)
  await tapOrClick(page, page.getByRole('menuitem', { name: 'Delete unit' }), isMobile)
  await expect(page.getByRole('alertdialog')).toContainText(/Delete/i)
  await tapOrClick(page, page.getByRole('alertdialog').getByRole('button', { name: 'Delete', exact: true }), isMobile)
  await expect(page.getByRole('button', { name: 'Actions for Unit 5' })).toHaveCount(0)
  await tapOrClick(page, page.getByRole('button', { name: 'Undo', exact: true }), isMobile)
  await expect(page.getByRole('button', { name: 'Actions for Unit 5' })).toHaveCount(1)

  // 5. Long unbroken unit name must not overflow at 360px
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

  // 6. Reload persistence + direct refreshes
  await page.reload({ waitUntil: 'networkidle' })
  await expect(page.getByRole('button', { name: /Unit 1, R1 done/i })).toBeVisible()
  await expect(page.getByRole('button', { name: longName, exact: true })).toBeVisible()

  await page.goto('/progress', { waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { name: /^Progress\.?$/i })).toBeVisible()
  await expect(page.getByRole('img', { name: /Radar chart of subject readiness/i })).toBeVisible()
  await expect(page.getByRole('grid', { name: /12-week daily revision activity grid/i })).toBeVisible()
  expect((await page.evaluate(() => document.documentElement.scrollWidth))).toBeLessThanOrEqual(
    await page.evaluate(() => window.innerWidth),
  )

  await page.goto('/login', { waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { name: 'Sign in to T TO DO' })).toBeVisible()
  await expect(page.getByText(/Cloud sync is (not configured|unavailable)/i)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Sign in', exact: true }).last()).toBeEnabled()
  await expect(page.getByRole('button', { name: /Continue without account/i })).toBeVisible()
  await tapOrClick(page, page.getByRole('button', { name: 'Create account', exact: true }), isMobile)
  await expect(page.getByRole('heading', { name: 'Create account' })).toBeVisible()
  await expect(page.getByText(/Cloud sync is (not configured|unavailable)/i)).toHaveCount(0)
  expect((await page.evaluate(() => document.documentElement.scrollWidth))).toBeLessThanOrEqual(
    await page.evaluate(() => window.innerWidth),
  )

  await page.goto('/profile', { waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { name: 'Profile details' })).toBeVisible()
  await page.getByLabel('Display name').fill('Touzeeh')
  await tapOrClick(page, page.getByRole('button', { name: 'Save profile' }), isMobile)
  await expect(page.getByText(/Profile saved/i)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Touzeeh' })).toBeVisible()
  expect((await page.evaluate(() => document.documentElement.scrollWidth))).toBeLessThanOrEqual(
    await page.evaluate(() => window.innerWidth),
  )

  await page.goto('/data', { waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { name: /^Data\.?$/i })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Account & cloud sync/i })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Preferences/i })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Exam timetable/i })).toBeVisible()
  await tapOrClick(page, page.getByRole('group', { name: 'Daily revision goal' }).getByRole('button', { name: '8', exact: true }), isMobile)
  await expect(page.getByRole('group', { name: 'Daily revision goal' }).getByRole('button', { name: '8', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await tapOrClick(page, page.getByRole('button', { name: /Sound on/i }), isMobile)
  await expect(page.getByRole('button', { name: /Sound off/i })).toBeVisible()
  await tapOrClick(page, page.getByRole('button', { name: /Sound off/i }), isMobile)
  await expect(page.getByRole('button', { name: /Sound on/i })).toBeVisible()

  // 7. Export -> Reset -> Import restores everything
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    tapOrClick(page, page.getByRole('button', { name: 'Export JSON backup' }), isMobile),
  ])
  const exportPath = await download.path()
  await expect(page.getByText('Last backup: Today')).toBeVisible()

  const resetTrigger = page.getByRole('button', { name: 'Reset all data' })
  await resetTrigger.scrollIntoViewIfNeeded()
  await tapOrClick(page, resetTrigger, isMobile)
  await page.getByLabel(/Type RESET to confirm/i).fill('RESET')
  await tapOrClick(page, page.getByRole('alertdialog').getByRole('button', { name: 'Reset all data' }), isMobile)
  expect((await readStoredStats(page)).studied).toBe(0)

  await page.locator('input[type="file"]').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{bad-json'),
  })
  await expect(page.getByRole('alert')).toContainText('Import rejected')

  await page.locator('input[type="file"]').setInputFiles(exportPath!)
  await tapOrClick(page, page.getByRole('button', { name: 'Replace current data' }), isMobile)
  const restored = await readStoredStats(page)
  expect(restored.studied).toBe(42)
  expect(restored.ticks).toBe(50)

  expect(consoleErrors).toEqual([])
  expect(pageErrors).toEqual([])
})

test('existing old v2 ticks survive intact on load with automatic status & schedule', async ({ page }) => {
  await page.goto('/')
  await page.evaluate((key) => {
    const legacy = {
      version: 2,
      state: {
        firstExamDate: '2027-01-15',
        theme: 'dark',
        lastSavedAt: '2026-12-20T10:00:00.000Z',
        lastBackupAt: null,
        subjects: [
          {
            id: 'data-structures',
            name: 'Data Structures',
            semester: 3,
            examDate: '2027-01-20',
            inEndSems: true,
            units: [
              { id: 'ds-u1', name: 'Arrays', studied: true, r1: true, r2: true, r3: true, r4: true, r5: true, pyqs: true, confidence: 'weak', lastTouched: '2026-12-28' },
              { id: 'ds-u2', name: 'Trees', studied: true, r1: false, r2: false, r3: false, r4: false, r5: false, pyqs: false, confidence: 'strong', lastTouched: '2026-12-28' },
            ],
          },
          {
            id: 'bcem',
            name: 'BCEM',
            semester: 2,
            examDate: null,
            inEndSems: true,
            units: [
              { id: 'bcem-u1', name: 'Bridges', studied: true, r1: false, r2: false, r3: false, r4: false, r5: false, pyqs: false, confidence: 'ok', lastTouched: '2026-05-15' },
            ],
          },
        ],
      },
    }
    localStorage.setItem(key, JSON.stringify(legacy))
  }, STORAGE_KEY)

  await page.reload({ waitUntil: 'networkidle' })
  // Dexter tactical dark HUD theme preserves all legacy v2 ticks safely
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  await page.goto('/subject/data-structures', { waitUntil: 'networkidle' })
  // All old ticks survived (including legacy PYQs in storage)
  await expect(page.getByRole('button', { name: /Arrays, R5 done/i })).toBeVisible()
  const savedPyqs = await page.evaluate((key) => {
    const d = JSON.parse(localStorage.getItem(key)!)
    return d.state.subjects.find((s: { id: string }) => s.id === 'data-structures').units[0].pyqs
  }, STORAGE_KEY)
  expect(savedPyqs).toBe(true)
  // Automatic status ignores stale manual confidence ('weak' -> 'Strong', 'strong' -> 'Weak')
  await expect(page.getByText('Strong', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Done', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Weak', { exact: true }).first()).toBeVisible()

  // Seeded v2 BCEM May 2026 migrated safely with ticks preserved
  await page.goto('/subject/bcem', { waitUntil: 'networkidle' })
  await expect(page.getByRole('button', { name: /Bridges, Studied done/i })).toBeVisible()
  const bcemDate = await page.evaluate((key) => {
    const d = JSON.parse(localStorage.getItem(key)!)
    return d.state.subjects.find((s: { id: string }) => s.id === 'bcem').units[0].lastTouched
  }, STORAGE_KEY)
  expect(bcemDate).toBe('2026-07-15')
})

test('corrupted localStorage shows recovery screen and preserves raw bytes', async ({ page }) => {
  await page.goto('/')
  await page.evaluate((key) => {
    localStorage.setItem(key, '{corrupted-raw-bytes!!!')
  }, STORAGE_KEY)
  await page.reload({ waitUntil: 'networkidle' })

  await expect(page.getByRole('heading', { name: 'Saved data could not be loaded' })).toBeVisible()
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe('{corrupted-raw-bytes!!!')
})

test('two open tabs sync and a stale tab never overwrites newer progress', async ({ context }) => {
  const tabA = await context.newPage()
  const tabB = await context.newPage()

  await tabA.goto('/')
  await tabA.evaluate(() => localStorage.clear())
  await tabA.reload({ waitUntil: 'networkidle' })
  await tabB.goto('/subject/oopm', { waitUntil: 'networkidle' })

  await tabA.goto('/subject/data-structures', { waitUntil: 'networkidle' })
  await tabA.getByRole('button', { name: /Unit 1, R1 not done/i }).click()
  await tabB.getByRole('button', { name: /Unit 1, R1 not done/i }).click()
  await tabB.waitForTimeout(150)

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

test('reduced motion, zero-unit & all-off subjects, quota warning, and offline PWA', async ({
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

  for (let i = 5; i >= 1; i -= 1) {
    await page.getByRole('button', { name: `Actions for Unit ${i}` }).click()
    await page.getByRole('menuitem', { name: 'Delete unit' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete', exact: true }).click()
  }
  await expect(page.getByText(/No units yet/i)).toBeVisible()
  await expect(page.getByText('0%')).toBeVisible()

  await page.evaluate(() => {
    const orig = Storage.prototype.setItem
    Storage.prototype.setItem = function () {
      throw new DOMException('Quota exceeded', 'QuotaExceededError')
    }
    ;(window as unknown as { __restoreSetItem: () => void }).__restoreSetItem = () => {
      Storage.prototype.setItem = orig
    }
  })
  await page.getByRole('button', { name: 'Add unit' }).click()
  await expect(page.getByRole('alert')).toContainText(/storage is full/i)
  await page.evaluate(() => (window as unknown as { __restoreSetItem: () => void }).__restoreSetItem())

  await page.evaluate((key) => {
    const raw = JSON.parse(localStorage.getItem(key)!)
    raw.state.lastBackupAt = new Date(Date.now() - 8 * 86_400_000).toISOString()
    for (const s of raw.state.subjects) s.inEndSems = false
    localStorage.setItem(key, JSON.stringify(raw))
  }, STORAGE_KEY)
  await page.goto('/', { waitUntil: 'networkidle' })
  await expect(page.getByText(/No exams/i)).toBeVisible()
  await expect(page.getByText(/Last backup: 8 days ago/i)).toBeVisible()

  const hasSw = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return false
    const reg = await navigator.serviceWorker.ready
    return Boolean(reg.active)
  })
  expect(hasSw).toBe(true)
  await page.reload({ waitUntil: 'networkidle' })
  const dataBeforeOffline = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)
  await ctx.setOffline(true)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: /Semester 3/i })).toBeVisible()
  await page.goto('/subject/maths-2', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: /^Maths 2\.?$/i })).toBeVisible()
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(dataBeforeOffline)
  await ctx.setOffline(false)

  await ctx.close()
})
