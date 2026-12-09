import type { Entry } from './entries'

export const STORAGE_KEY = 'tree-hole.entries'
const FORMAT_VERSION = 1

export class EntriesUnavailableError extends Error {}
export class UnsupportedJournalVersionError extends Error {}

const invalidFormat = 'The journal file is invalid.'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isTimestamp(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString() === value
}

function isEntry(value: unknown): value is Entry {
  return (
    isRecord(value) &&
    typeof value.id === 'string' && value.id.length > 0 &&
    typeof value.body === 'string' &&
    isTimestamp(value.createdAt) &&
    isTimestamp(value.updatedAt)
  )
}

export function parseEntries(raw: string): Entry[] {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    throw new Error(invalidFormat)
  }
  if (!isRecord(data) || !Number.isInteger(data.version)) throw new Error(invalidFormat)
  if (data.version !== FORMAT_VERSION) throw new UnsupportedJournalVersionError()
  if (!Array.isArray(data.entries)) throw new Error(invalidFormat)

  const entries: unknown[] = data.entries
  if (!entries.every(isEntry) || new Set(entries.map(({ id }) => id)).size !== entries.length) {
    throw new Error(invalidFormat)
  }
  return entries
}

export function serializeEntries(entries: Entry[], indentation?: number): string {
  return JSON.stringify({ version: FORMAT_VERSION, entries }, null, indentation)
}

export function readEntries(): Entry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw === null ? [] : parseEntries(raw)
  } catch {
    throw new EntriesUnavailableError()
  }
}

export async function updateEntries(change: (entries: Entry[]) => Entry[]): Promise<Entry[]> {
  const commit = () => {
    const current = readEntries()
    const next = change(current)
    if (next !== current) window.localStorage.setItem(STORAGE_KEY, serializeEntries(next))
    return next
  }

  // Coordinate read-modify-write transactions with other tabs on secure origins.
  return navigator.locks ? navigator.locks.request(STORAGE_KEY, commit) : commit()
}
