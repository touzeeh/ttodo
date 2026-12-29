import { expect, test } from '@playwright/test'

test('progress compares subjects weakest first with colored, labeled bars', async ({
  page,
}) => {
  await page.goto('/progress')

  await expect(
    page.getByRole('heading', { name: 'Subjects · weakest first' }),
  ).toBeVisible()
  await expect(page.getByRole('progressbar')).toHaveCount(13)

  const subjects = page.locator('article')
  await expect(subjects).toHaveCount(10)
  await expect(subjects.first()).toContainText('Digital System')
  await expect(subjects.nth(1)).toContainText('Data Structures')
  await expect(subjects.nth(2)).toContainText('Discrete Maths')

  await expect(
    page.getByRole('progressbar', { name: 'Digital System exam ready' }),
  ).toHaveAttribute('aria-valuenow', '5')
})

test('progress bars honor reduced motion and keep their numeric values', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/progress')

  const overall = page.getByRole('progressbar', { name: 'Overall exam ready' })
  await expect(overall).toHaveAttribute('aria-valuenow', '24')
  await expect(page.locator('header').getByText('24%', { exact: true })).toBeVisible()
})
