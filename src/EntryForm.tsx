import { useLocale } from './locale'
import { ArrowRight, CircleAlert, LockKeyhole } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ENTRY_LENGTH_LABEL, EntryChangedError, MAX_ENTRY_LENGTH, entryLength, validateBody } from './entries'
import { EntriesUnavailableError } from './storage'

interface EntryFormProps {
  initialBody?: string
  pending: boolean
  onSave: (body: string) => Promise<void>
  onCancel?: () => void
}

function saveError(error: unknown): string {
  if (error instanceof EntryChangedError) {
    return 'This entry changed in another tab. Copy your draft before closing and reopening the entry.'
  }
  if (error instanceof EntriesUnavailableError) {
    return 'Saved entries couldn’t be loaded. Your draft is still here. Try again when history is available.'
  }
  return 'The entry couldn’t be saved. Your draft is still here. Try again.'
}

export function EntryForm({ initialBody = '', pending, onSave, onCancel }: EntryFormProps) {
  const { t } = useLocale()
  const [draft, setDraft] = useState(initialBody)
  const [validation, setValidation] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const inputId = useId()
  const countId = `${inputId}-length`
  const validationId = `${inputId}-error`
  const length = entryLength(draft)
  const overLimit = length > MAX_ENTRY_LENGTH
  const editing = Boolean(onCancel)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const message = validateBody(draft)
    setValidation(message)
    if (message) {
      textarea.current?.focus()
      return
    }

    setFailure(null)
    try {
      await onSave(draft.trim())
      setDraft('')
    } catch (error) {
      setFailure(saveError(error))
    }
  }

  return (
    <form className="entry-form" onSubmit={submit} aria-busy={pending}>
      <label className="visually-hidden" htmlFor={inputId}>{t("Entry text")}</label>
      <div className="entry-input" data-invalid={overLimit || Boolean(validation)}>
        <textarea
          id={inputId}
          ref={textarea}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value)
            setValidation(null)
          }}
          placeholder={t("What’s on your mind?")}
          readOnly={pending}
          autoFocus={editing}
          aria-invalid={overLimit || Boolean(validation)}
          aria-describedby={validation ? `${countId} ${validationId}` : countId}
        />
        <div className="input-meta">
          <span id={countId} className={overLimit ? 'over-limit' : undefined}>
            {length.toLocaleString('en')} / {ENTRY_LENGTH_LABEL}<span className="visually-hidden">{t("characters")}</span>
          </span>
        </div>
      </div>
      {validation && (
        <p id={validationId} className="inline-error" role="alert"><CircleAlert size={17} aria-hidden="true" />{t(validation)}</p>
      )}
      {failure && <p className="inline-error" role="alert"><CircleAlert size={17} aria-hidden="true" />{t(failure)}</p>}
      <div className="form-footer">
        {editing ? (
          <button type="button" className="button button-secondary" onClick={onCancel} disabled={pending}>{t("Cancel")}
          </button>
        ) : (
          <p className="storage-note">
            <LockKeyhole size={16} aria-hidden="true" />
            <span>{t("Entries are saved in this browser. Clearing site data removes them.")}</span>
          </p>
        )}
        <button type="submit" className="button button-primary" disabled={pending}>
          {pending ? t("Saving…") : editing ? t("Save changes") : t("Save entry")}
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
    </form>
  )
}
