import { expect, test } from '@playwright/test'

const origin = 'https://pilot.example/'
const top = { mediaId: '17890000000000011', targetUrl: 'https://www.threads.com/@pilottester/post/TestA', status: 'pending', publishedId: null }
const nested = { mediaId: '17890000000000012', targetUrl: 'https://www.threads.com/@pilottester/post/TestB', status: 'pending', publishedId: null }
const replies = {
  en: `Thanks for tagging Tree Hole. If you’d like to pause and reflect, check in here: ${origin}`,
  'zh-Hant-HK': `謝謝你標註 Tree Hole。想停一停、整理思緒的話，可以來這裡寫幾句： ${origin}`,
  'yue-Hant-HK': `多謝你標註 Tree Hole。想停一停、理吓思緒，可以入嚟寫幾句： ${origin}`,
}

test('previews the exact post and reply targets before a signed-in operator sends or skips', async ({ page }) => {
  let sendEnabled = false
  let signedIn = true
  const items = [{ ...top }, { ...nested }]
  const actions: unknown[] = []
  await page.route('http://127.0.0.1:4175/', async (route) => {
    const response = await route.fetch()
    const html = (await response.text()).replace('</head>',
      '<meta name="tree-hole-google" content="available" /><meta name="tree-hole-threads-review" content="available" /></head>')
    await route.fulfill({ response, body: html })
  })
  await page.route('https://accounts.google.com/gsi/client', (route) => route.fulfill({ status: 503 }))
  await page.route('**/api/auth/session', (route) => route.fulfill({
    json: signedIn ? { signedIn } : { signedIn, clientId: 'fixture.apps.googleusercontent.com', nonce: 'fixture-nonce' },
  }))
  await page.route('**/api/auth/logout', (route) => {
    signedIn = false
    return route.fulfill({ status: 204 })
  })
  await page.route('**/api/threads/reviews', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { items, replies, sendEnabled } })
    const action = route.request().postDataJSON()
    actions.push(action)
    const item = items.find(({ mediaId }) => mediaId === action.mediaId)
    if (!item) return route.fulfill({ status: 404 })
    item.status = action.type === 'skip' ? 'skipped' : 'sent'
    return route.fulfill({ json: { status: item.status } })
  })

  await page.goto('/')
  const toggle = page.getByText('Review Threads mentions', { exact: true })
  await toggle.focus()
  await page.keyboard.press('Enter')
  const post = page.getByRole('region', { name: `Mention ${top.mediaId}` })
  const reply = page.getByRole('region', { name: `Mention ${nested.mediaId}` })
  await expect(post.getByRole('link')).toHaveAttribute('href', top.targetUrl)
  await expect(reply.getByRole('link')).toHaveAttribute('href', nested.targetUrl)
  await expect(post.getByText(replies.en)).toBeVisible()
  await post.getByLabel('Reply language').selectOption('zh-Hant-HK')
  await reply.getByLabel('Reply language').selectOption('yue-Hant-HK')
  await expect(post.locator('blockquote')).toHaveText(replies['zh-Hant-HK'])
  await expect(reply.locator('blockquote')).toHaveText(replies['yue-Hant-HK'])
  await expect(reply.locator('blockquote')).toHaveAttribute('lang', 'yue-Hant-HK')
  await expect(post.getByRole('button', { name: 'Send public reply' })).toBeDisabled()
  await expect(reply.getByRole('button', { name: 'Send public reply' })).toBeDisabled()
  await toggle.click()
  expect(actions).toEqual([])

  sendEnabled = true
  await toggle.click()
  await page.getByRole('button', { name: 'Refresh queue' }).click()
  await reply.getByRole('button', { name: 'Send public reply' }).click()
  await expect(reply.getByText(/Public reply sent/)).toBeVisible()
  await post.getByRole('button', { name: 'Skip mention' }).click()
  await expect(post.getByText(/Skipped/)).toBeVisible()
  expect(actions).toEqual([
    { type: 'send', locale: 'yue-Hant-HK', text: replies['yue-Hant-HK'], mediaId: nested.mediaId, targetUrl: nested.targetUrl },
    { type: 'skip', mediaId: top.mediaId, targetUrl: top.targetUrl },
  ])
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(toggle).toHaveCount(0)
})
