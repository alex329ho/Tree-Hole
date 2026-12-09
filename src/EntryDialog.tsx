import { useLocale } from './locale'
import { CircleAlert, PenLine, Trash2, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { EntryForm } from './EntryForm'
import { EntryChangedError, formatEntryDate } from './entries'
import type { Entry } from './entries'

interface EntryDialogProps {
  entry: Entry
  pending: boolean
  onEdit: (body: string) => Promise<void>
  onDelete: () => Promise<void>
  onClose: (deleted?: boolean) => void
}

type Mode = 'read' | 'edit' | 'delete'

export function EntryDialog({ entry, pending, onEdit, onDelete, onClose }: EntryDialogProps) {
  const { locale, t } = useLocale()
  const [mode, setMode] = useState<Mode>('read')
  const [failure, setFailure] = useState<string | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const keepRef = useRef<HTMLButtonElement>(null)
  const titleId = useId()
  const confirmationId = useId()

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  useEffect(() => {
    if (mode === 'read') titleRef.current?.focus()
    if (mode === 'delete') keepRef.current?.focus()
  }, [mode])

  function close(deleted?: boolean) {
    dialogRef.current?.close()
    onClose(deleted)
  }

  function backToEntry() {
    setFailure(null)
    setMode('read')
  }

  async function deleteEntry() {
    if (pending) return
    setFailure(null)
    try {
      await onDelete()
      close(true)
    } catch (error) {
      setFailure(error instanceof EntryChangedError
        ? 'This entry changed in another tab. Reopen it from history before deleting it.'
        : 'The entry couldn’t be deleted. Try again.')
    }
  }

  return (
    <dialog
      className="entry-dialog"
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={mode === 'delete' ? confirmationId : undefined}
      onCancel={(event) => {
        event.preventDefault()
        if (pending) return
        if (mode === 'read') close()
        else backToEntry()
      }}
    >
      <div className="dialog-heading">
        <h2 id={titleId} ref={titleRef} tabIndex={-1}>
          {mode === 'delete' ? t("Delete this entry?") : mode === 'edit' ? t("Edit entry") : t("Your entry")}
        </h2>
        <button
          type="button"
          className="icon-button"
          aria-label={mode === 'read' ? t("Close entry") : t("Return to entry")}
          disabled={pending}
          onClick={() => mode === 'read' ? close() : backToEntry()}
        >
          <X size={21} aria-hidden="true" />
        </button>
      </div>

      {mode === 'read' && (
        <>
          <p className="entry-dates">
            <time dateTime={entry.createdAt}>{formatEntryDate(entry.createdAt, locale)}</time>
            {entry.updatedAt !== entry.createdAt && (
              <span>{t("Edited")} <time dateTime={entry.updatedAt}>{formatEntryDate(entry.updatedAt, locale)}</time></span>
            )}
          </p>
          <div className="entry-body">{entry.body}</div>
          <div className="dialog-actions">
            <button type="button" className="button button-quiet-danger" onClick={() => setMode('delete')}>
              <Trash2 size={17} aria-hidden="true" />{t("Delete")}
            </button>
            <button type="button" className="button button-primary" onClick={() => setMode('edit')}>
              <PenLine size={17} aria-hidden="true" />{t("Edit entry")}
            </button>
          </div>
        </>
      )}

      {mode === 'edit' && (
        <EntryForm
          initialBody={entry.body}
          pending={pending}
          onSave={async (body) => {
            await onEdit(body)
            backToEntry()
          }}
          onCancel={backToEntry}
        />
      )}

      {mode === 'delete' && (
        <>
          <p id={confirmationId} className="confirmation-copy">{t("This permanently removes the entry from this browser.")}
          </p>
          {failure && <p className="inline-error" role="alert"><CircleAlert size={17} aria-hidden="true" />{t(failure)}</p>}
          <div className="dialog-actions confirm-actions">
            <button type="button" className="button button-secondary" ref={keepRef} onClick={backToEntry} disabled={pending}>{t("Keep entry")}
            </button>
            <button type="button" className="button button-danger" onClick={deleteEntry} disabled={pending}>
              {pending ? t("Deleting…") : t("Delete entry")}
            </button>
          </div>
        </>
      )}
    </dialog>
  )
}
