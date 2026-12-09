import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const threadsIntent = 'https://www.threads.com/intent/post'

function clipboardCalls(page: Page): Promise<string[]> {
  return page.evaluate(() => Reflect.get(window, 'testClipboardWrites'))
}

test('cancels without sharing, then copies only the exact reviewed text and opens an empty intent', async ({ page, context, isMobile }) => {
  await page.addInitScript(() => {
    const writes: string[] = []
    Object.defineProperty(window, 'testClipboardWrites', { value: writes })
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text: string) => { writes.push(text) } },
    })
  })
  const external: Array<{ url: string; referrer?: string; body: string | null }> = []
  await context.route((url) => /(^|\.)threads\.(com|net)$/.test(url.hostname), async (route) => {
    const request = route.request()
    external.push({ url: request.url(), referrer: request.headers().referer, body: request.postData() })
    await route.fulfill({ contentType: 'text/html', body: '<title>Threads intent fixture</title>' })
  })
  await page.goto('/')
  await page.getByText('Add a Threads link').click()
  await page.getByRole('textbox', { name: 'Threads link' }).fill('https://www.threads.com/@synthetic/post/private-reference')
  await page.getByRole('button', { name: 'Start private chat' }).click()
  await expect(page.getByRole('alert')).toHaveText('Enter some text to continue.')
  expect(external).toEqual([])
  await page.getByRole('textbox', { name: 'Your words' }).fill('Synthetic private chat. Keep this in the chat.')
  await page.getByRole('radio', { name: /^Listen/ }).press('ArrowLeft')
  await expect(page.getByRole('radio', { name: /Help me rethink my reply/ })).toBeChecked()
  await page.getByRole('button', { name: 'Start private chat' }).click()
  await expect(page.getByRole('heading', { name: 'Help me rethink my reply' })).toBeVisible()
  const preview = page.getByRole('button', { name: 'Share preview' })
  const dialog = page.getByRole('dialog')
  const input = dialog.getByRole('textbox', { name: 'Reflection text' })
  const exact = '  A synthetic reflection.\nOnly these words.  '

  for (const dismiss of ['Cancel', 'Close dialog']) {
    await preview.click()
    await input.fill(exact)
    await dialog.getByRole('button', { name: 'Continue' }).click()
    await dialog.getByRole('button', { name: dismiss }).click()
    await expect(dialog).toBeHidden()
    expect(external).toEqual([])
    expect(await clipboardCalls(page)).toEqual([])
  }

  await preview.click()
  await expect(input).toHaveValue('')
  await input.fill('a'.repeat(501))
  await dialog.getByRole('button', { name: 'Continue' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Keep your reflection to 500 characters or fewer.')
  await input.fill(exact)
  await dialog.getByRole('button', { name: 'Continue' }).click()
  const copy = dialog.getByRole('button', { name: 'Copy reflection' })
  await (isMobile ? copy.tap() : copy.click())
  await expect(dialog.getByRole('status')).toHaveText('Reflection copied.')
  expect(await clipboardCalls(page)).toEqual([exact])
  expect(external).toEqual([])

  const link = dialog.getByRole('link', { name: 'Open in Threads' })
  await expect(link).toHaveAttribute('href', threadsIntent)
  const newTab = context.waitForEvent('page')
  await (isMobile ? link.tap() : link.click())
  const threads = await newTab
  await threads.waitForLoadState()
  expect(threads.url()).toBe(threadsIntent)
  expect(external).toEqual([{ url: threadsIntent, referrer: undefined, body: null }])
  expect(await clipboardCalls(page)).toEqual([exact])
  await threads.close()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(preview).toBeFocused()
})
