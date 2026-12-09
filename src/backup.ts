import { validateBody } from './entries'
import type { Entry } from './entries'
import { parseEntries, readEntries, serializeEntries } from './storage'

export interface RestoreReport {
  imported: number
  skipped: number
  conflicted: number
}

export function parseBackup(raw: string): Entry[] {
  const entries = parseEntries(raw)
  if (entries.some((entry) => (
    !entry.id.trim() ||
    validateBody(entry.body) !== null ||
    Date.parse(entry.updatedAt) < Date.parse(entry.createdAt)
  ))) {
    throw new Error('The backup contains an invalid entry.')
  }
  return entries
}

export function mergeBackup(current: Entry[], backup: Entry[]) {
  const byId = new Map(current.map((entry) => [entry.id, entry]))
  const additions: Entry[] = []
  const report: RestoreReport = { imported: 0, skipped: 0, conflicted: 0 }

  for (const incoming of backup) {
    const existing = byId.get(incoming.id)
    if (!existing) {
      additions.push(incoming)
      report.imported++
    } else if (
      existing.body === incoming.body &&
      existing.createdAt === incoming.createdAt &&
      existing.updatedAt === incoming.updatedAt
    ) {
      report.skipped++
    } else {
      report.conflicted++
    }
  }

  return { entries: additions.length ? [...current, ...additions] : current, report }
}

export function downloadBackup() {
  const json = serializeEntries(readEntries(), 2)
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `tree-hole-backup-${new Date().toISOString().slice(0, 10)}.json`
  try {
    document.body.append(link)
    link.click()
  } finally {
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
