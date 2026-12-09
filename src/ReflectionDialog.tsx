import { useLocale } from './locale'
import { X } from 'lucide-react'
import { useId, useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'

interface ReflectionDialogProps {
  title: string
  onDismiss: () => void
  busy?: boolean
  children: ReactNode
}

export function ReflectionDialog({ title, onDismiss, busy, children }: ReflectionDialogProps) {
  const { t } = useLocale()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const titleId = useId()

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    const trigger = document.activeElement
    dialog?.showModal()
    return () => {
      dialog?.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [])

  useLayoutEffect(() => titleRef.current?.focus({ preventScroll: true }), [title])

  return (
    <dialog
      className="entry-dialog reflection-dialog"
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onDismiss()
      }}
    >
      <div className="dialog-heading">
        <h2 id={titleId} tabIndex={-1} ref={titleRef}>{title}</h2>
        <button type="button" className="icon-button" onClick={onDismiss} aria-label={t("Close dialog")} disabled={busy}>
          <X size={21} aria-hidden="true" />
        </button>
      </div>
      {children}
    </dialog>
  )
}
