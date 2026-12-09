import { useLocale } from './locale'
import { Download, Upload } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { downloadBackup, parseBackup } from './backup'
import type { RestoreReport } from './backup'
import type { Entry } from './entries'
import { UnsupportedJournalVersionError } from './storage'

interface BackupControlsProps {
  pending: boolean
  onRestore: (backup: Entry[]) => Promise<RestoreReport>
}

export function BackupControls({ pending, onRestore }: BackupControlsProps) {
  const { t } = useLocale()
  const [reading, setReading] = useState(false)
  const [incoming, setIncoming] = useState<Entry[] | null>(null)
  const [error, setError] = useState('')
  const [result, setResult] = useState<RestoreReport | null>(null)
  const [restoreError, setRestoreError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const restoreTrigger = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const headingId = useId()
  const noteId = useId()
  const dialogTitleId = useId()
  const dialogDescriptionId = useId()

  useLayoutEffect(() => {
    if (incoming) {
      dialog.current?.showModal()
      cancel.current?.focus()
    }
  }, [incoming])

  function exportBackup() {
    setError('')
    setResult(null)
    try {
      downloadBackup()
    } catch {
      setError('The backup couldn’t be exported. Check that your history is available and try again.')
    }
  }

  async function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return

    setReading(true)
    setError('')
    setResult(null)
    try {
      setIncoming(parseBackup(await file.text()))
    } catch (error) {
      setError(error instanceof UnsupportedJournalVersionError
        ? 'This backup version is unsupported. Your journal was unchanged.'
        : 'This file isn’t a valid Tree Hole backup. Your journal was unchanged.')
    } finally {
      setReading(false)
    }
  }

  function closeRestore() {
    dialog.current?.close()
    setIncoming(null)
    setRestoreError('')
    requestAnimationFrame(() => restoreTrigger.current?.focus())
  }

  async function restore() {
    if (!incoming || pending) return
    setRestoreError('')
    try {
      const { imported, skipped, conflicted } = await onRestore(incoming)
      closeRestore()
      setResult({ imported, skipped, conflicted })
    } catch {
      setRestoreError('The backup couldn’t be restored. Your journal was unchanged. Try again.')
    }
  }

  return (
    <section className="panel backup" aria-labelledby={headingId}>
      <div className="backup-content">
        <div>
          <h2 id={headingId}>{t("Journal backup")}</h2>
          <p id={noteId} className="confirmation-copy">{t("Entries live in this browser. Downloaded backups contain readable journal text.")}
          </p>
        </div>
        <div className="backup-actions">
          <button type="button" className="button button-secondary" aria-describedby={noteId} onClick={exportBackup} disabled={pending || reading}>
            <Download size={17} aria-hidden="true" />{t("Export backup")}
          </button>
          <button
            type="button"
            className="button button-secondary"
            ref={restoreTrigger}
            aria-describedby={noteId}
            aria-disabled={reading}
            onClick={() => {
              if (!reading) input.current?.click()
            }}
            disabled={pending}
          >
            <Upload size={17} aria-hidden="true" /> {reading ? t("Reading backup…") : t("Restore backup")}
          </button>
          <input ref={input} type="file" accept=".json,application/json" onChange={chooseFile} hidden />
        </div>
      </div>
      {error && <p className="inline-error" role="alert">{t(error)}</p>}
      <p className="backup-result" role="status">{result && t('{imported} imported, {skipped} skipped, {conflicted} conflicted.', { ...result })}</p>

      <dialog
        className="entry-dialog"
        ref={dialog}
        aria-labelledby={dialogTitleId}
        aria-describedby={dialogDescriptionId}
        onCancel={(event) => {
          event.preventDefault()
          if (!pending) closeRestore()
        }}
      >
        <div className="dialog-heading"><h2 id={dialogTitleId}>{t("Restore this backup?")}</h2></div>
        <p id={dialogDescriptionId} className="confirmation-copy">{t("Entries in this backup will be merged into your journal. If an entry has the same ID, the current entry is kept.")}
        </p>
        {restoreError && <p className="inline-error" role="alert">{t(restoreError)}</p>}
        <div className="dialog-actions confirm-actions">
          <button type="button" ref={cancel} className="button button-secondary" onClick={closeRestore} disabled={pending}>{t("Cancel")}
          </button>
          <button type="button" className="button button-primary" onClick={restore} disabled={pending}>
            {pending ? t("Restoring…") : t("Restore entries")}
          </button>
        </div>
      </dialog>
    </section>
  )
}
