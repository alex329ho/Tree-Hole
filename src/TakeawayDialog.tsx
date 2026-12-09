import { useLocale } from './locale'
import { useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { validateBody } from './entries'
import { ReflectionDialog } from './ReflectionDialog'

interface TakeawayDialogProps {
  onDismiss: () => void
  onSave: (body: string) => Promise<void>
}

export function TakeawayDialog({ onDismiss, onSave }: TakeawayDialogProps) {
  const { t } = useLocale()
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const id = useId()

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const invalid = validateBody(body)
    setError(invalid ?? '')
    if (invalid) {
      input.current?.focus()
      return
    }
    setSaving(true)
    try {
      await onSave(body.trim())
      onDismiss()
    } catch {
      setError('The takeaway couldn’t be saved. Your draft is still here.')
      setSaving(false)
    }
  }

  return (
    <ReflectionDialog title={t("Save a takeaway")} onDismiss={onDismiss} busy={saving}>
      <form className="reflection-dialog-form" onSubmit={save}>
        <p className="confirmation-copy">{t("Write what you want to keep in the journal on this browser.")}</p>
        <label className="reflection-label" htmlFor={id}>{t("Your takeaway")}</label>
        <textarea className="reflection-field reflection-area" id={id} ref={input} rows={5} value={body}
          autoComplete="off" spellCheck={false}
          onChange={(event) => { setBody(event.target.value); setError('') }} readOnly={saving} />
        {error && <p className="inline-error" role="alert">{t(error)}</p>}
        <div className="dialog-actions confirm-actions">
          <button type="button" className="button button-secondary" disabled={saving} onClick={onDismiss}>{t("Cancel")}</button>
          <button type="submit" className="button button-primary" disabled={saving}>{saving ? t("Saving…") : t("Save to journal")}</button>
        </div>
      </form>
    </ReflectionDialog>
  )
}
