export const MAX_ENTRY_LENGTH = 5000
export const ENTRY_LENGTH_LABEL = MAX_ENTRY_LENGTH.toLocaleString('en')

export interface Entry {
  id: string
  body: string
  createdAt: string
  updatedAt: string
}

export function formatEntryDate(timestamp: string, locale = 'en'): string {
  return new Intl.DateTimeFormat(locale === 'yue-Hant-HK' ? 'zh-Hant-HK' : locale, {
    dateStyle: 'medium', timeStyle: 'short',
  }).format(new Date(timestamp))
}

export function entryLength(body: string): number {
  return Array.from(body.trim()).length
}

export function validateBody(body: string): string | null {
  const length = entryLength(body)
  if (length === 0) return 'Write something before saving.'
  if (length > MAX_ENTRY_LENGTH) {
    return `Keep your entry to ${ENTRY_LENGTH_LABEL} characters or fewer.`
  }
  return null
}

export function createEntry(body: string): Entry {
  const timestamp = new Date().toISOString()
  const id = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  return { id, body, createdAt: timestamp, updatedAt: timestamp }
}

export function reviseEntry(entry: Entry, body: string): Entry {
  const updatedAt = new Date(Math.max(Date.now(), Date.parse(entry.updatedAt) + 1)).toISOString()
  return { ...entry, body, updatedAt }
}

export class EntryChangedError extends Error {}

export function requireCurrentEntry(entries: Entry[], original: Entry): void {
  const current = entries.find(({ id }) => id === original.id)
  if (current?.updatedAt !== original.updatedAt) throw new EntryChangedError()
}
