import { useEffect, useState } from 'react'

const path = '/api/threads/reviews'
const languages = { en: 'English', 'zh-Hant-HK': '繁體中文', 'yue-Hant-HK': '粵語' } as const
type Language = keyof typeof languages
type Item = { mediaId: string; targetUrl: string; status: 'pending' | 'skipped' | 'sent' | 'sending' | 'failed' | 'unavailable'; publishedId: string | null }
type Queue = { items: Item[]; replies: Record<Language, string>; sendEnabled: boolean }

const statuses: Record<Item['status'], string> = {
  pending: 'Awaiting review',
  skipped: 'Skipped',
  sent: 'Public reply sent',
  sending: 'Send started. Check Threads if the status does not change.',
  failed: 'Send could not be confirmed. Check the target on Threads.',
  unavailable: 'The exact mention is no longer available.',
}

async function readQueue(signal?: AbortSignal): Promise<Queue | null> {
  const response = await fetch(path, { signal, cache: 'no-store', redirect: 'error' })
  if (response.status === 401 || response.status === 403) return null
  if (!response.ok) throw new Error('Could not load the review queue')
  return response.json()
}

export function ThreadsReview() {
  const [queue, setQueue] = useState<Queue | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    void readQueue(AbortSignal.any([controller.signal, AbortSignal.timeout(8000)])).then(setQueue).catch(() => {
      if (!controller.signal.aborted) setMessage('Could not load mentions. Reload the page to try again.')
    })
    return () => controller.abort()
  }, [])

  async function review(item?: Item, locale?: Language) {
    setBusy(true)
    setMessage('')
    try {
      if (item && queue) {
        const { mediaId, targetUrl } = item
        const action = locale ? { type: 'send', locale, text: queue.replies[locale] } : { type: 'skip' }
        const response = await fetch(path, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'error',
          body: JSON.stringify({ mediaId, targetUrl, ...action }), signal: AbortSignal.timeout(20_000),
        })
        const result = await response.json().catch(() => null)
        const status = result?.status as Item['status'] | undefined
        setMessage(status && Object.hasOwn(statuses, status) ? statuses[status] : 'The review action could not be confirmed.')
      }
      setQueue(await readQueue(AbortSignal.timeout(8000)))
    } catch {
      setMessage(item ? 'The review action could not be confirmed. Refresh the queue and check Threads before sending.' : 'Could not refresh the queue.')
    } finally {
      setBusy(false)
    }
  }

  if (!queue) return message ? <p role="status" lang="en">{message}</p> : null
  return (
    <details className="panel threads-review" lang="en">
      <summary>Review Threads mentions</summary>
      <div className="threads-review-content">
        {!queue.sendEnabled && <p>Public sending is disabled. You can preview or skip mentions.</p>}
        <button type="button" className="button button-secondary" onClick={() => void review()} disabled={busy}>Refresh queue</button>
        <p role="status">{message}</p>
        {queue.items.length === 0 ? <p>No tester mentions.</p> : (
          <ul className="threads-review-list">
            {queue.items.map((item) => (
              <li key={item.mediaId}>
                <MentionPreview item={item} queue={queue} busy={busy} review={review} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  )
}

function MentionPreview({ item, queue, busy, review }: { item: Item; queue: Queue; busy: boolean; review: (item: Item, locale?: Language) => Promise<void> }) {
  const [locale, setLocale] = useState<Language>('en')
  return (
    <section aria-label={`Mention ${item.mediaId}`}>
      <strong>Reply target</strong>
      <a className="threads-review-target" href={item.targetUrl} target="_blank" rel="noreferrer">{item.targetUrl}</a>
      <p>Media ID {item.mediaId} · {statuses[item.status]}{item.publishedId && ` · Reply ID ${item.publishedId}`}</p>
      {item.status === 'pending' && (
        <>
          <label>
            Reply language{' '}
            <select value={locale} onChange={(event) => setLocale(event.target.value as Language)} disabled={busy}>
              {Object.entries(languages).map(([code, label]) => <option key={code} value={code} lang={code}>{label}</option>)}
            </select>
          </label>
          <p><strong>Exact public reply</strong></p>
          <blockquote lang={locale}>{queue.replies[locale]}</blockquote>
          <div className="threads-review-actions">
            <button type="button" className="button button-secondary" disabled={busy} onClick={() => void review(item)}>Skip mention</button>
            <button type="button" className="button button-primary" disabled={busy || !queue.sendEnabled} onClick={() => void review(item, locale)}>Send public reply</button>
          </div>
        </>
      )}
    </section>
  )
}
