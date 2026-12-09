import { readFile } from 'node:fs/promises'
import { devices, expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { Entry } from '../src/entries'
import { STORAGE_KEY, serializeEntries } from '../src/storage'

const note: Entry = {
  id: 'synthetic-original',
  body: 'Synthetic backup note\nA second line.',
  createdAt: '2026-03-01T10:00:00.000Z',
  updatedAt: '2026-03-02T10:00:00.000Z',
}

const backup = (page: Page) => page.getByRole('region', { name: 'Journal backup' })
const confirmation = (page: Page) => page.getByRole('dialog', { name: 'Restore this backup?' })

async function chooseBackup(page: Page, contents: string | Buffer) {
  const picker = page.waitForEvent('filechooser')
  await backup(page).getByRole('button', { name: 'Restore backup' }).click()
  await (await picker).setFiles({
    name: 'tree-hole-synthetic.json',
    mimeType: 'application/json',
    buffer: Buffer.from(contents),
  })
}

async function confirmRestore(page: Page, report: string) {
  await confirmation(page).getByRole('button', { name: 'Restore entries' }).click()
  await expect(confirmation(page)).toBeHidden()
  await expect(backup(page).getByRole('status')).toHaveText(report)
}

function storedJournal(page: Page) {
  return page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)
}

test('downloads an exact backup and restores it in a fresh profile', async ({ page, browser, isMobile }) => {
  await page.goto('/#journal')
  await page.getByRole('textbox', { name: 'Entry text' }).fill(note.body)
  await page.getByRole('button', { name: 'Save entry' }).click()
  const row = page.getByRole('button', { name: /Synthetic backup note/ })
  await row.click()
  await page.getByRole('button', { name: 'Edit entry' }).click()
  await page.getByRole('dialog').getByRole('textbox').fill(`${note.body}\nEdited.`)
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('dialog').getByText('Edited.', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Close entry' }).click()

  const downloadEvent = page.waitForEvent('download')
  const exportButton = backup(page).getByRole('button', { name: 'Export backup' })
  await (isMobile ? exportButton.tap() : exportButton.click())
  const download = await downloadEvent
  expect(download.suggestedFilename()).toMatch(/^tree-hole-backup-.*\.json$/)
  const exported = await readFile(await download.path())
  const saved = JSON.parse((await storedJournal(page))!)
  expect(JSON.parse(exported.toString())).toEqual(saved)
  expect(saved.entries[0].updatedAt).not.toBe(saved.entries[0].createdAt)

  const fresh = await browser.newContext(isMobile ? devices['Pixel 7'] : undefined)
  try {
    const restored = await fresh.newPage()
    await restored.goto(page.url())
    await expect(restored.getByText('No entries yet')).toBeVisible()
    await chooseBackup(restored, exported)
    await expect(confirmation(restored).getByRole('button', { name: 'Cancel' })).toBeFocused()
    await confirmRestore(restored, '1 imported, 0 skipped, 0 conflicted.')
    await restored.reload()
    await restored.getByRole('button', { name: /Synthetic backup note/ }).click()
    await expect(restored.getByRole('dialog').locator('.entry-body')).toHaveJSProperty('textContent', `${note.body}\nEdited.`)
    expect(JSON.parse((await storedJournal(restored))!)).toEqual(saved)
  } finally {
    await fresh.close()
  }
})

test('skips an identical re-import and keeps current entries on conflicts', async ({ page }) => {
  await page.goto('/#journal')
  const second = { ...note, id: 'synthetic-second', body: 'Synthetic unchanged note' }
  const third = { ...note, id: 'synthetic-third', body: 'Synthetic new note' }
  const original = serializeEntries([note, second])
  await chooseBackup(page, original)
  await confirmRestore(page, '2 imported, 0 skipped, 0 conflicted.')

  await chooseBackup(page, original)
  await confirmRestore(page, '0 imported, 2 skipped, 0 conflicted.')
  expect(await storedJournal(page)).toBe(original)

  await chooseBackup(page, serializeEntries([{ ...note, body: 'Synthetic conflicting note' }, second, third]))
  await confirmRestore(page, '1 imported, 1 skipped, 1 conflicted.')
  expect(await storedJournal(page)).toBe(serializeEntries([note, second, third]))
})

test('rejects an invalid whole file and an unsupported version before writing', async ({ page }) => {
  await page.goto('/#journal')
  const original = serializeEntries([note])
  await chooseBackup(page, original)
  await confirmRestore(page, '1 imported, 0 skipped, 0 conflicted.')

  const addition = { ...note, id: 'synthetic-second' }
  for (const file of [
    'not JSON',
    serializeEntries([addition, { ...note, createdAt: 'invalid' }]),
    serializeEntries([addition, { ...note, body: ' ' }]),
    serializeEntries([addition, { ...addition, body: 'Duplicate ID' }]),
  ]) {
    await chooseBackup(page, file)
    await expect(backup(page).getByRole('alert')).toContainText('isn’t a valid Tree Hole backup')
    await expect(confirmation(page)).toBeHidden()
    expect(await storedJournal(page)).toBe(original)
  }

  await chooseBackup(page, JSON.stringify({ version: 42, entries: [addition] }))
  await expect(backup(page).getByRole('alert')).toContainText('version is unsupported')
  await expect(confirmation(page)).toBeHidden()
  expect(await storedJournal(page)).toBe(original)
})

test('leaves the journal unchanged when a restore is canceled', async ({ page }) => {
  await page.goto('/#journal')
  const original = serializeEntries([note])
  await chooseBackup(page, original)
  await confirmRestore(page, '1 imported, 0 skipped, 0 conflicted.')

  await chooseBackup(page, serializeEntries([{ ...note, id: 'synthetic-second' }]))
  await confirmation(page).getByRole('button', { name: 'Cancel' }).click()
  await expect(confirmation(page)).toBeHidden()
  await expect(backup(page).getByRole('button', { name: 'Restore backup' })).toBeFocused()
  expect(await storedJournal(page)).toBe(original)
  await expect(backup(page).getByRole('status')).toBeEmpty()
})

test('leaves the journal intact on failed writes and allows retry', async ({ page }) => {
  await page.goto('/#journal')
  const original = serializeEntries([note])
  await chooseBackup(page, original)
  await confirmRestore(page, '1 imported, 0 skipped, 0 conflicted.')

  const addition = { ...note, id: 'synthetic-second', body: 'Synthetic retry note' }
  await chooseBackup(page, serializeEntries([addition]))
  await page.evaluate((key) => {
    const setItem = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, value) {
      if (name === key) {
        Storage.prototype.setItem = setItem
        throw new DOMException('Synthetic write failure', 'QuotaExceededError')
      }
      setItem.call(this, name, value)
    }
  }, STORAGE_KEY)
  await confirmation(page).getByRole('button', { name: 'Restore entries' }).click()
  await expect(confirmation(page).getByRole('alert')).toContainText('Your journal was unchanged')
  expect(await storedJournal(page)).toBe(original)
  await confirmRestore(page, '1 imported, 0 skipped, 0 conflicted.')
  expect(await storedJournal(page)).toBe(serializeEntries([note, addition]))
})
