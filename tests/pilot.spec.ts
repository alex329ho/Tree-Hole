import { expect, test } from '@playwright/test'
import emergency from '../src/emergency.json' with { type: 'json' }

test('requires invitation and consent and sends only selected session text', async ({ page }) => {
  const received: unknown[] = []
  let releaseFirstReply = () => {}
  const firstReply = new Promise<void>((resolve) => { releaseFirstReply = resolve })
  let access = 0
  await page.route('http://127.0.0.1:4175/', async (route) => {
    const response = await route.fetch()
    const html = (await response.text()).replace('</head>', '<meta name="tree-hole-google" content="available" /><meta name="tree-hole-pilot" content="available" /></head>')
    await route.fulfill({ response, body: html })
  })
  await page.route('**/api/auth/session', (route) => route.fulfill({ json: { signedIn: true } }))
  await page.route('**/api/reflection/access', async (route) => {
    access++
    expect(route.request().postData()).toBeNull()
    expect(route.request().headers().authorization).toBe(`Bearer ${'a'.repeat(64)}`)
    await route.fulfill({ status: 204 })
  })
  await page.route('**/api/reflection', async (route) => {
    received.push(route.request().postDataJSON())
    if (received.length === 1) await firstReply
    if (received.length === 2) {
      await route.fulfill({ status: 504 })
      return
    }
    if (received.length === 3) {
      await route.fulfill({ contentType: 'application/json', body: 'not JSON' })
      return
    }
    if (received.length === 4) {
      await route.fulfill({ json: { text: 'We can pause here. You can take some space and decide what feels safe and useful to do next.' } })
      return
    }
    if (received.length === 5) {
      await route.fulfill({ json: { text: emergency.en.immediateHelp, immediateDanger: true } })
      return
    }
    await route.fulfill({ json: { text: 'Synthetic provider fixture. Would it help to pause before replying?' } })
  })

  await page.goto('/')
  await page.getByText('Invited pilot', { exact: true }).click()
  await page.getByLabel('Pilot access code').fill('a'.repeat(64))
  await page.getByRole('button', { name: 'Unlock AI' }).click()
  await expect(page.getByRole('checkbox', { name: 'Use pilot AI for this check-in' })).toBeChecked()
  expect(access).toBe(1)
  const opening = 'Synthetic pilot opening.'
  await page.getByRole('textbox', { name: 'Your words' }).fill(opening)
  await page.getByText('Add a Threads link').click()
  await page.getByRole('textbox', { name: 'Threads link' }).fill('https://www.threads.com/@synthetic/post/test')
  const start = page.getByRole('button', { name: 'Start private chat' })
  await start.click()
  const consent = page.getByRole('dialog', { name: 'Send to OpenAI?' })
  await expect(consent.getByLabel('Text to send')).toHaveText(opening)
  expect(received).toHaveLength(0)
  await consent.getByRole('button', { name: 'Cancel' }).click()
  expect(received).toHaveLength(0)
  await expect(page.getByRole('textbox', { name: 'Your words' })).toHaveValue(opening)

  await start.click()
  await consent.getByRole('button', { name: 'Send to OpenAI' }).click()
  const urgentHelp = page.getByRole('dialog', { name: 'Get urgent help' })
  try {
    await expect(consent.getByRole('button', { name: 'Sending…' })).toBeDisabled()
    await consent.getByRole('button', { name: 'Get urgent help' }).click()
    await expect(urgentHelp.getByText(emergency.en.immediateHelp)).toBeVisible()
    await expect.poll(() => received.length).toBe(1)
  } finally {
    releaseFirstReply()
  }
  await expect(page.locator('#chat-title')).toBeVisible()
  await expect(urgentHelp.getByText(emergency.en.immediateHelp)).toBeVisible()
  await urgentHelp.getByRole('button', { name: 'Close', exact: true }).click()
  const helpButton = page.getByRole('button', { name: 'Get urgent help' })
  await expect(helpButton).toBeFocused()
  const log = page.getByRole('log', { name: 'Conversation' })
  await expect(log.getByText('Tree Hole · AI reply')).toHaveCount(1)
  expect(received[0]).toEqual({ mode: 'listen', locale: 'en', messages: [{ role: 'user', text: opening }] })

  const draft = page.getByRole('textbox', { name: 'Your message' })
  const send = page.getByRole('button', { name: 'Send to AI' })
  await draft.fill('Synthetic follow-up with a draft kept on timeout.')
  await send.click()
  await expect(page.getByRole('alert')).toHaveText('Pilot AI took too long. Try again.')
  await expect(draft).toHaveValue('Synthetic follow-up with a draft kept on timeout.')
  expect(received).toHaveLength(2)
  await helpButton.click()
  await expect(urgentHelp.getByText(emergency.en.immediateHelp)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(helpButton).toBeFocused()
  expect(received).toHaveLength(2)
  await send.click()
  await expect(page.getByRole('alert')).toHaveText('Pilot AI returned an unusable reply. Try again.')
  await expect(draft).toHaveValue('Synthetic follow-up with a draft kept on timeout.')
  await helpButton.click()
  await expect(urgentHelp.getByText(emergency.en.immediateHelp)).toBeVisible()
  await page.keyboard.press('Escape')
  await send.click()
  await expect(log.getByText('Tree Hole · AI reply')).toHaveCount(2)
  await expect(log.getByText('We can pause here.', { exact: false })).toBeVisible()
  await helpButton.click()
  await expect(urgentHelp.getByText(emergency.en.immediateHelp)).toBeVisible()
  await page.keyboard.press('Escape')
  expect(received).toHaveLength(4)
  expect(received[2]).toEqual(received[1])
  expect(received[3]).toEqual(received[1])
  expect(received[1]).toEqual({ mode: 'listen', locale: 'en', messages: [
    { role: 'user', text: opening },
    { role: 'assistant', text: 'Synthetic provider fixture. Would it help to pause before replying?' },
    { role: 'user', text: 'Synthetic follow-up with a draft kept on timeout.' },
  ] })
  await draft.fill('Synthetic immediate-danger fixture.')
  await send.click()
  await expect(log.getByText('Immediate help', { exact: true })).toBeVisible()
  await expect(log.getByText(emergency.en.immediateHelp)).toBeVisible()
  await helpButton.click()
  await expect(urgentHelp.getByText(emergency.en.immediateHelp)).toBeVisible()
  await page.keyboard.press('Escape')
  expect(received).toHaveLength(5)
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0])
})
