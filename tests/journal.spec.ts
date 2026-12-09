import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { Entry } from '../src/entries'
import { STORAGE_KEY } from '../src/storage'

const composer = (page: Page) => page.getByRole('region', { name: 'New entry' })
const history = (page: Page) => page.getByRole('region', { name: 'Your entries' })

async function writeEntry(page: Page, body: string) {
  await composer(page).getByRole('textbox', { name: 'Entry text' }).fill(body)
  await composer(page).getByRole('button', { name: 'Save entry' }).click()
  await expect(composer(page).getByRole('status')).toHaveText('Entry saved')
}

async function readStored(page: Page): Promise<{ version: number; entries: Entry[] }> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), STORAGE_KEY)
}

async function failNextWrite(page: Page) {
  await page.evaluate((key) => {
    const setItem = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, value) {
      if (name === key) {
        Storage.prototype.setItem = setItem
        throw new DOMException('Synthetic storage quota failure', 'QuotaExceededError')
      }
      setItem.call(this, name, value)
    }
  }, STORAGE_KEY)
}

test('saves, reopens after reload, edits, and deletes a plain-text entry', async ({ page, isMobile }) => {
  const initial = 'Synthetic woodland note\n<em>Keep this line as text.</em>'
  const edited = 'Synthetic woodland note, revised\nSecond line remains.'
  const captured: string[] = []
  page.on('request', (request) => captured.push(request.url(), request.postData() ?? ''))
  page.on('console', (message) => captured.push(message.text()))

  await page.goto('/#journal')
  await expect(history(page).getByText('No entries yet')).toBeVisible()
  await composer(page).getByRole('textbox', { name: 'Entry text' }).fill(`  ${initial}\n`)
  const save = composer(page).getByRole('button', { name: 'Save entry' })
  await (isMobile ? save.tap() : save.click())
  await expect(composer(page).getByRole('status')).toHaveText('Entry saved')

  const firstSave = await readStored(page)
  expect(firstSave.version).toBe(1)
  expect(firstSave.entries).toHaveLength(1)
  expect(firstSave.entries[0].body).toBe(initial)
  expect(firstSave.entries[0].createdAt).toBe(firstSave.entries[0].updatedAt)

  await page.reload()
  const row = history(page).getByRole('button', { name: /Synthetic woodland note/ })
  await (isMobile ? row.tap() : row.click())
  const dialog = page.getByRole('dialog')
  const body = dialog.locator('.entry-body')
  await expect(body).toHaveJSProperty('textContent', initial)
  await expect(body).toHaveCSS('white-space', 'pre-wrap')
  await expect(body.locator('em')).toHaveCount(0)

  await dialog.getByRole('button', { name: 'Edit entry' }).click()
  await dialog.getByRole('textbox', { name: 'Entry text' }).fill('Synthetic cancelled revision')
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(body).toHaveJSProperty('textContent', initial)
  await dialog.getByRole('button', { name: 'Edit entry' }).click()
  await dialog.getByRole('textbox', { name: 'Entry text' }).fill(edited)
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(body).toHaveJSProperty('textContent', edited)

  const updated = (await readStored(page)).entries[0]
  expect(updated.id).toBe(firstSave.entries[0].id)
  expect(updated.createdAt).toBe(firstSave.entries[0].createdAt)
  expect(Date.parse(updated.updatedAt)).toBeGreaterThan(Date.parse(updated.createdAt))

  await page.reload()
  await history(page).getByRole('button', { name: /woodland note, revised/ }).click()
  await expect(body).toHaveJSProperty('textContent', edited)
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(dialog.getByRole('heading', { name: 'Delete this entry?' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Keep entry' }).click()
  await expect(body).toHaveJSProperty('textContent', edited)
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  const confirm = dialog.getByRole('button', { name: 'Delete entry' })
  await (isMobile ? confirm.tap() : confirm.click())
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await expect(history(page).getByText('No entries yet')).toBeVisible()
  expect(captured.some((item) => /synthetic(%20|\+| )woodland/i.test(item))).toBe(false)
})

test('rejects whitespace and overlong text and accepts the exact limit', async ({ page }) => {
  await page.goto('/#journal')
  const editor = composer(page)
  const input = editor.getByRole('textbox', { name: 'Entry text' })
  const save = editor.getByRole('button', { name: 'Save entry' })
  await input.fill(' \n\t ')
  await save.click()
  await expect(editor.getByRole('alert')).toHaveText('Write something before saving.')
  await expect(input).toBeFocused()

  const atLimit = '葉'.repeat(4999) + '🌱'
  await input.fill(`${atLimit}!`)
  await save.click()
  await expect(editor.getByRole('alert')).toContainText('5,000 characters or fewer')
  await expect(input).toHaveValue(`${atLimit}!`)
  await expect(history(page).getByText('No entries yet')).toBeVisible()

  await writeEntry(page, `  ${atLimit}\n`)
  expect((await readStored(page)).entries[0].body).toBe(atLimit)
})

test('keeps drafts and saved entries intact when storage writes fail', async ({ page }) => {
  await page.goto('/#journal')
  const editor = composer(page)
  const input = editor.getByRole('textbox', { name: 'Entry text' })
  const text = 'Synthetic draft that should survive a failed save.'
  await input.fill(text)
  await failNextWrite(page)
  await editor.getByRole('button', { name: 'Save entry' }).click()
  await expect(editor.getByRole('alert')).toContainText('Your draft is still here')
  await expect(input).toHaveValue(text)
  await expect(history(page).getByText('No entries yet')).toBeVisible()
  await editor.getByRole('button', { name: 'Save entry' }).click()
  await expect(editor.getByRole('status')).toHaveText('Entry saved')

  await history(page).getByRole('button', { name: /Synthetic draft/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Edit entry' }).click()
  const edit = dialog.getByRole('textbox', { name: 'Entry text' })
  await edit.fill('Synthetic updated draft')
  await failNextWrite(page)
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Your draft is still here')
  await expect(edit).toHaveValue('Synthetic updated draft')
  expect((await readStored(page)).entries[0].body).toBe(text)
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(dialog.locator('.entry-body')).toHaveText('Synthetic updated draft')

  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await failNextWrite(page)
  await dialog.getByRole('button', { name: 'Delete entry' }).click()
  await expect(dialog.getByRole('alert')).toContainText('couldn’t be deleted')
  expect((await readStored(page)).entries[0].body).toBe('Synthetic updated draft')
  await dialog.getByRole('button', { name: 'Delete entry' }).click()
  await expect(history(page).getByText('No entries yet')).toBeVisible()
})

test('distinguishes unavailable history and protects unfamiliar stored data', async ({ page }) => {
  await page.goto('/#journal')
  const raw = '{"version":2,"entries":[]}'
  await page.evaluate(({ key, raw }) => localStorage.setItem(key, raw), { key: STORAGE_KEY, raw })
  await page.reload()
  await expect(history(page).getByRole('alert')).toHaveText('History couldn’t be loaded')
  await expect(history(page).getByText('No entries yet')).toHaveCount(0)

  const input = composer(page).getByRole('textbox', { name: 'Entry text' })
  await input.fill('Synthetic entry with unavailable history.')
  await composer(page).getByRole('button', { name: 'Save entry' }).click()
  await expect(composer(page).getByRole('alert')).toContainText('Saved entries couldn’t be loaded')
  await expect(input).toHaveValue('Synthetic entry with unavailable history.')
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(raw)

  await page.evaluate((key) => localStorage.removeItem(key), STORAGE_KEY)
  await history(page).getByRole('button', { name: 'Try again' }).click()
  await expect(history(page).getByText('No entries yet')).toBeVisible()
  await composer(page).getByRole('button', { name: 'Save entry' }).click()
  await expect(composer(page).getByRole('status')).toHaveText('Entry saved')
})

test('keeps creation order and catches stale edits from another tab', async ({ page, context }) => {
  await page.goto('/#journal')
  await writeEntry(page, 'Synthetic first entry')
  await writeEntry(page, 'Synthetic second entry')
  const rows = history(page).getByRole('button')
  await expect(rows.nth(0)).toContainText('Synthetic second entry')
  await expect(rows.nth(1)).toContainText('Synthetic first entry')

  await rows.nth(1).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Edit entry' }).click()
  await dialog.getByRole('textbox', { name: 'Entry text' }).fill('Synthetic unsaved change')

  const other = await context.newPage()
  await other.goto('/#journal')
  await history(other).getByRole('button', { name: /Synthetic first entry/ }).click()
  const otherDialog = other.getByRole('dialog')
  await otherDialog.getByRole('button', { name: 'Edit entry' }).click()
  await otherDialog.getByRole('textbox', { name: 'Entry text' }).fill('Synthetic update from another tab')
  await otherDialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(otherDialog.locator('.entry-body')).toHaveText('Synthetic update from another tab')

  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(dialog.getByRole('alert')).toContainText('changed in another tab')
  await expect(dialog.getByRole('textbox', { name: 'Entry text' })).toHaveValue('Synthetic unsaved change')
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await dialog.getByRole('button', { name: 'Close entry' }).click()
  await expect(rows.nth(0)).toContainText('Synthetic second entry')
  await expect(rows.nth(1)).toContainText('Synthetic update from another tab')
})

test('supports keyboard focus and keeps layouts inside the viewport', async ({ page, isMobile }) => {
  if (isMobile) {
    await page.setViewportSize({ width: 320, height: 720 })
    await page.route('**/*.{woff,woff2}', (route) => route.abort())
  }
  await page.goto('/#journal')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)

  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to editor' })).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  const input = composer(page).getByRole('textbox', { name: 'Entry text' })
  await expect(input).toBeFocused()
  await page.keyboard.insertText('Synthetic keyboard entry ' + 'x'.repeat(300))
  await page.keyboard.press('Tab')
  await expect(composer(page).getByRole('button', { name: 'Save entry' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(composer(page).getByRole('status')).toHaveText('Entry saved')

  const row = history(page).getByRole('button', { name: /Synthetic keyboard entry/ })
  await row.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading')).toBeFocused()
  const body = dialog.locator('.entry-body')
  expect(await body.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(await body.evaluate((element) => element.clientWidth))
  await dialog.getByRole('button', { name: 'Delete', exact: true }).press('Enter')
  await expect(dialog.getByRole('button', { name: 'Keep entry' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog.getByRole('heading', { name: 'Your entry' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(row).toBeFocused()
})
