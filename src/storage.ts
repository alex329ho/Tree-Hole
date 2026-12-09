import type { Entry } from './entries'

export const STORAGE_KEY = 'tree-hole.entries'
const FORMAT_VERSION = 1

export class EntriesUnavailableError extends Error {}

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

export function readEntries(): Entry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === null) return []

    const data: unknown = JSON.parse(raw)
    if (!isRecord(data) || data.version !== FORMAT_VERSION || !Array.isArray(data.entries)) {
      throw new EntriesUnavailableError()
    }
    const entries: unknown[] = data.entries
    if (!entries.every(isEntry) || new Set(entries.map(({ id }) => id)).size !== entries.length) {
      throw new EntriesUnavailableError()
    }
    return entries
  } catch {
    throw new EntriesUnavailableError()
  }
}

export async function updateEntries(change: (entries: Entry[]) => Entry[]): Promise<Entry[]> {
  const commit = () => {
    const next = change(readEntries())
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: FORMAT_VERSION, entries: next }))
    return next
  }

  // Coordinate read-modify-write transactions with other tabs on secure origins.
  return navigator.locks ? navigator.locks.request(STORAGE_KEY, commit) : commit()
}
