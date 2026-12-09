import { BookOpen, Check, ChevronRight, CircleAlert, NotebookPen, PenLine, TreeDeciduous } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import forest from './assets/forest.webp'
import { BackupControls } from './BackupControls'
import { EntryDialog } from './EntryDialog'
import { EntryForm } from './EntryForm'
import { mergeBackup } from './backup'
import type { RestoreReport } from './backup'
import { createEntry, formatEntryDate, requireCurrentEntry, reviseEntry } from './entries'
import type { Entry } from './entries'
import { EntriesUnavailableError, STORAGE_KEY, readEntries, updateEntries } from './storage'

function loadHistory(): Entry[] | null {
  try {
    return readEntries()
  } catch {
    return null
  }
}

export function App() {
  const [entries, setEntries] = useState(loadHistory)
  const [opened, setOpened] = useState<Entry | null>(null)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')
  const historyHeading = useRef<HTMLHeadingElement>(null)
  const sorted = entries && [...entries].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))

  useEffect(() => {
    function refreshHistory(event: StorageEvent) {
      if (event.key === STORAGE_KEY || event.key === null) setEntries(loadHistory())
    }
    window.addEventListener('storage', refreshHistory)
    return () => window.removeEventListener('storage', refreshHistory)
  }, [])

  async function persist(change: (stored: Entry[]) => Entry[], message = '') {
    setPending(true)
    setNotice('')
    try {
      setEntries(await updateEntries(change))
      setNotice(message)
    } catch (error) {
      if (error instanceof EntriesUnavailableError) setEntries(null)
      throw error
    } finally {
      setPending(false)
    }
  }

  async function restoreBackup(backup: Entry[]): Promise<RestoreReport> {
    const report: RestoreReport = { imported: 0, skipped: 0, conflicted: 0 }
    await persist((stored) => {
      const merged = mergeBackup(stored, backup)
      Object.assign(report, merged.report)
      return merged.entries
    })
    return report
  }

  return (
    <>
      <a className="skip-link" href="#write">Skip to editor</a>
      <header className="site-header">
        <div className="container header-content">
          <a className="wordmark" href="#top" aria-label="Tree Hole home">
            <span className="brand-icon"><TreeDeciduous size={22} strokeWidth={1.65} aria-hidden="true" /></span>
            Tree Hole
          </a>
          <nav aria-label="Journal">
            <a className="nav-link nav-write" href="#write"><PenLine size={16} aria-hidden="true" /> Write</a>
            <a className="nav-link" href="#history"><BookOpen size={16} aria-hidden="true" /> History</a>
          </nav>
        </div>
      </header>

      <main className="container page" id="top">
        <section className="hero" aria-labelledby="hero-title">
          <img className="hero-image" src={forest} alt="" fetchPriority="high" />
          <div className="hero-copy">
            <h1 id="hero-title">A quiet place<br />to put it down.</h1>
            <p>A personal journal for everyday thoughts.</p>
          </div>
        </section>

        <div className="journal-layout">
          <section className="panel composer" id="write" aria-labelledby="write-title" tabIndex={-1} onInput={() => setNotice('')}>
            <div className="panel-heading">
              <span className="heading-icon"><PenLine size={19} strokeWidth={1.8} aria-hidden="true" /></span>
              <h2 id="write-title">New entry</h2>
              <span className="save-status" role="status">
                {notice && <><Check size={16} aria-hidden="true" />{notice}</>}
              </span>
            </div>
            <EntryForm
              pending={pending}
              onSave={async (body) => {
                const entry = createEntry(body)
                await persist((stored) => [entry, ...stored], 'Entry saved')
              }}
            />
          </section>

          <section className="panel history" id="history" aria-labelledby="history-title" tabIndex={-1}>
            <div className="panel-heading">
              <span className="heading-icon"><BookOpen size={19} strokeWidth={1.8} aria-hidden="true" /></span>
              <h2 id="history-title" ref={historyHeading} tabIndex={-1}>Your entries</h2>
            </div>
            {sorted === null ? (
              <div className="history-placeholder">
                <span className="placeholder-icon"><CircleAlert size={26} strokeWidth={1.5} aria-hidden="true" /></span>
                <p className="placeholder-title" role="alert">History couldn’t be loaded</p>
                <p className="placeholder-description">Try reading your browser storage again.</p>
                <button type="button" className="button button-secondary" onClick={() => setEntries(loadHistory())}>
                  Try again
                </button>
              </div>
            ) : sorted.length === 0 ? (
              <div className="history-placeholder">
                <span className="placeholder-icon"><NotebookPen size={29} strokeWidth={1.4} aria-hidden="true" /></span>
                <p className="placeholder-title">No entries yet</p>
                <p className="placeholder-description">Save your first entry to start your journal.</p>
              </div>
            ) : (
              <ul className="entry-list" aria-label="Saved entries">
                {sorted.map((entry) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      className="entry-row"
                      onClick={(event) => {
                        event.currentTarget.focus()
                        setOpened(entry)
                      }}
                    >
                      <span className="entry-row-content">
                        <span className="entry-excerpt">{entry.body.slice(0, 160)}{entry.body.length > 160 && '…'}</span>
                        <time dateTime={entry.createdAt}>{formatEntryDate(entry.createdAt)}</time>
                      </span>
                      <ChevronRight size={17} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <BackupControls pending={pending} onRestore={restoreBackup} />
      </main>

      {opened && (
        <EntryDialog
          entry={opened}
          pending={pending}
          onClose={(deleted) => {
            setOpened(null)
            if (deleted) historyHeading.current?.focus()
          }}
          onEdit={async (body) => {
            const updated = reviseEntry(opened, body)
            await persist((stored) => {
              requireCurrentEntry(stored, opened)
              return stored.map((entry) => entry.id === opened.id ? updated : entry)
            }, 'Entry updated')
            setOpened(updated)
          }}
          onDelete={async () => {
            await persist((stored) => {
              requireCurrentEntry(stored, opened)
              return stored.filter((entry) => entry.id !== opened.id)
            }, 'Entry deleted')
          }}
        />
      )}
    </>
  )
}
