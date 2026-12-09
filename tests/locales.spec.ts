import { expect, test } from '@playwright/test'
import emergency from '../src/emergency.json' with { type: 'json' }

const examples = [
  {
    locale: 'en', post: '  I said we could revisit it Friday, but my reply came out sharp.  ',
    reply: 'You mentioned Friday and felt your reply came out sharp. What did you wish your words had conveyed?',
    field: 'Your words', followUp: 'Your message', listen: 'Listen', cool: 'Help me cool down', rethink: 'Help me rethink my reply', help: 'Get urgent help',
    unlock: 'Unlock AI', invitation: 'Invited pilot', code: 'Pilot access code', start: 'Start private chat',
    consent: 'Send to OpenAI?', sendToProvider: 'Send to OpenAI', exact: 'Text to send',
    journal: 'Journal', backup: 'Export backup', restore: 'Restore backup', signOut: 'Sign out', share: 'Share preview',
  },
  {
    locale: 'zh-Hant-HK', post: '我說星期五再談，但回覆的語氣有點生硬。',
    reply: '你提到想星期五再談，也在意回覆的語氣有點生硬。你希望那句話傳達甚麼？',
    field: '你寫的 Threads 貼文或回覆', followUp: '你的訊息', listen: '聆聽', cool: '幫我冷靜', rethink: '幫我重新思考回覆', help: '尋求緊急協助',
    unlock: '啟用 AI', invitation: '受邀試用', code: '試用存取碼', start: '開始私人對話',
    consent: '傳送給 OpenAI？', sendToProvider: '傳送給 OpenAI', exact: '將傳送的文字',
    journal: '日記', backup: '匯出備份', restore: '還原備份', signOut: '登出', share: '分享預覽',
  },
  {
    locale: 'yue-Hant-HK', post: '我話星期五再傾，但覆嗰陣語氣硬咗少少。',
    reply: '你話想星期五再傾，又介意自己覆嗰陣語氣硬咗少少。你本來想對方明白啲咩？',
    field: '你寫嘅 Threads 貼文或回覆', followUp: '你嘅訊息', listen: '聽我講', cool: '陪我冷靜吓', rethink: '陪我諗過點覆', help: '搵緊急支援',
    unlock: '解鎖 AI', invitation: '受邀試用', code: '試用存取碼', start: '開始傾吓',
    consent: '傳畀 OpenAI？', sendToProvider: '傳畀 OpenAI', exact: '準備傳送嘅文字',
    journal: '日記', backup: '匯出備份', restore: '還原備份', signOut: '登出', share: '分享預覽',
  },
] as const

for (const [index, sample] of examples.entries()) {
  test(`uses ${sample.locale} before sign-in and preserves the draft, chat, and local journal`, async ({ page }) => {
    const next = examples[(index + 1) % examples.length]
    const followUp = 'Draft stays as written. 唔好改。'
    let signedIn = false
    let aiRequests = 0
    await page.route('http://127.0.0.1:4175/', async (route) => {
      const response = await route.fetch()
      await route.fulfill({ response, body: (await response.text()).replace('</head>',
        '<meta name="tree-hole-google" content="available" /><meta name="tree-hole-pilot" content="available" /></head>') })
    })
    await page.route('https://accounts.google.com/gsi/client', (route) => route.fulfill({
      contentType: 'text/javascript',
      body: `window.google = { accounts: { id: {
        initialize(options) { this.options = options },
        renderButton(parent) {
          const button = parent.appendChild(document.createElement('button'));
          button.textContent = 'Google sign-in fixture';
          button.onclick = () => this.options.callback({ credential: 'synthetic:' + this.options.nonce });
        }
      } } };`,
    }))
    await page.route('**/api/auth/session', (route) => route.fulfill({
      json: signedIn ? { signedIn } : { signedIn, clientId: 'fixture.apps.googleusercontent.com', nonce: 'fixture-nonce' },
    }))
    await page.route('**/api/auth/google', async (route) => {
      expect(route.request().postDataJSON()).toEqual({ credential: 'synthetic:fixture-nonce' })
      signedIn = true
      await route.fulfill({ status: 204 })
    })
    await page.route('**/api/auth/logout', async (route) => {
      signedIn = false
      await route.fulfill({ status: 204 })
    })
    await page.route('**/api/reflection/access', (route) => route.fulfill({ status: signedIn ? 204 : 401 }))
    await page.route('**/api/reflection', async (route) => {
      aiRequests++
      expect(signedIn).toBe(true)
      expect(route.request().postDataJSON()).toEqual({
        mode: 'listen', locale: aiRequests === 1 ? sample.locale : next.locale, messages: [
          { role: 'user', text: sample.post },
          ...(aiRequests === 1 ? [] : [{ role: 'assistant', text: sample.reply }, { role: 'user', text: followUp }]),
        ],
      })
      await route.fulfill({ json: { text: aiRequests === 1 ? sample.reply : next.reply } })
    })
    const journal = JSON.stringify({ version: 1, entries: [
      { id: 'fixture-entry', body: '舊日記照原文。', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
    ] })
    await page.addInitScript((saved) => {
      if (!localStorage.getItem('tree-hole.entries')) localStorage.setItem('tree-hole.entries', saved)
    }, journal)
    await page.goto('/')
    const language = page.locator('.language-selector')
    await language.selectOption(sample.locale)
    await expect(page.locator('html')).toHaveAttribute('lang', sample.locale)
    await expect(page.getByText(sample.invitation, { exact: true })).toHaveCount(0)
    const help = page.getByRole('button', { name: sample.help })
    await help.click()
    await expect(page.getByRole('dialog').getByText(emergency[sample.locale].immediateHelp)).toBeVisible()
    await page.keyboard.press('Escape')
    expect(aiRequests).toBe(0)
    for (const mode of [sample.listen, sample.cool, sample.rethink]) {
      await expect(page.getByRole('radio', { name: new RegExp(mode) })).toBeVisible()
    }

    await page.getByRole('textbox', { name: sample.field }).fill(sample.post)
    await page.getByRole('button', { name: 'Google sign-in fixture' }).click()
    await page.getByText(sample.invitation, { exact: true }).click()
    await page.getByLabel(sample.code, { exact: true }).fill('a'.repeat(64))
    await page.getByRole('button', { name: sample.unlock }).click()
    await expect(page.getByRole('checkbox')).toBeChecked()
    await page.getByRole('button', { name: sample.start }).click()
    const consent = page.getByRole('dialog', { name: sample.consent })
    await expect(consent.getByLabel(sample.exact)).toHaveJSProperty('textContent', sample.post)
    expect(aiRequests).toBe(0)
    await consent.getByRole('button', { name: sample.sendToProvider }).click()
    const log = page.getByRole('log')
    await expect(log.getByText(sample.reply)).toBeVisible()

    await page.getByRole('textbox', { name: sample.followUp }).fill(followUp)
    await language.selectOption(next.locale)
    await expect(page.getByRole('textbox', { name: next.followUp })).toHaveValue(followUp)
    await expect(log.getByText(sample.reply)).toBeVisible()
    await expect(log.locator('.chat-user .chat-text')).toHaveJSProperty('textContent', sample.post)
    const send = { en: 'Send to AI', 'zh-Hant-HK': '傳送給 AI', 'yue-Hant-HK': '傳畀 AI' }
    await page.getByRole('button', { name: send[next.locale], exact: true }).click()
    await expect(log.getByText(next.reply)).toBeVisible()
    await expect(log.getByText(sample.reply)).toBeVisible()
    await page.getByRole('button', { name: next.share }).click()
    await expect(page.getByRole('dialog', { name: next.share })).toBeVisible()
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: next.signOut }).click()
    await expect(log).toBeHidden()
    await expect(page.getByRole('textbox', { name: next.field })).toHaveValue('')
    await expect(page.getByText(next.invitation, { exact: true })).toHaveCount(0)
    expect(aiRequests).toBe(2)
    await page.getByRole('link', { name: next.journal, exact: true }).click()
    await expect(page.getByRole('button', { name: /舊日記照原文/ })).toBeVisible()
    await expect(page.getByRole('button', { name: next.backup })).toBeVisible()
    await expect(page.getByRole('button', { name: next.restore })).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('tree-hole.entries'))).toBe(journal)
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', next.locale)
  })
}
