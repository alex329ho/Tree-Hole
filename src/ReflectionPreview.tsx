import { ArrowRight } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ReflectionDialog } from './ReflectionDialog'
import { REFLECTION_LIMIT } from './reflection'
import type { ReflectionMessage } from './reflection'

interface ReflectionPreviewProps {
  messages: ReflectionMessage[]
  onDismiss: () => void
}

export function ReflectionPreview({ messages, onDismiss }: ReflectionPreviewProps) {
  const [source, setSource] = useState('')
  const [text, setText] = useState('')
  const [review, setReview] = useState(false)
  const [error, setError] = useState('')
  const id = useId()
  const input = useRef<HTMLTextAreaElement>(null)
  const count = Array.from(text).length

  function continueToReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!text.trim() || count > REFLECTION_LIMIT) {
      setError(!text.trim() ? 'Enter a reflection to continue.' : `Keep your reflection to ${REFLECTION_LIMIT} characters or fewer.`)
      input.current?.focus()
      return
    }
    setReview(true)
    setError('')
  }

  return (
    <ReflectionDialog title={review ? 'Review reflection' : 'Share preview'} onDismiss={onDismiss}>
      {review ? (
        <>
          <p className="confirmation-copy">Review the exact text you chose to share.</p>
          <div className="reflection-quote" aria-label="Selected reflection">{text}</div>
          <div className="dialog-actions confirm-actions">
            <button type="button" className="button button-secondary" onClick={() => setReview(false)}>Back to edit</button>
            <button type="button" className="button button-primary" onClick={onDismiss}>Back to chat</button>
          </div>
        </>
      ) : (
        <form onSubmit={continueToReview} className="reflection-dialog-form">
          <p className="confirmation-copy">Start with a chat excerpt or write a short reflection. You can edit every word.</p>
          <label className="reflection-label" htmlFor={`${id}-source`}>Start with</label>
          <select
            className="reflection-field"
            id={`${id}-source`}
            value={source}
            onChange={(event) => {
              const selection = event.target.value
              setSource(selection)
              setText(selection ? messages[Number(selection)].text : '')
              setError('')
            }}
          >
            <option value="">Write a reflection</option>
            {messages.map((message, index) => (
              <option key={index} value={index}>
                {message.role === 'user' ? 'You' : 'Tree Hole'} · {message.text.slice(0, 55)}{message.text.length > 55 ? '…' : ''}
              </option>
            ))}
          </select>
          <label className="reflection-label" htmlFor={`${id}-text`}>Reflection text</label>
          <textarea
            className="reflection-field reflection-area"
            id={`${id}-text`}
            ref={input}
            value={text}
            onChange={(event) => { setText(event.target.value); setError('') }}
            aria-invalid={Boolean(error) || count > REFLECTION_LIMIT}
            aria-describedby={`${id}-count`}
            autoComplete="off"
            spellCheck={false}
            rows={5}
          />
          <p className="reflection-count" id={`${id}-count`}>{count} / {REFLECTION_LIMIT} characters</p>
          {error && <p className="inline-error" role="alert">{error}</p>}
          <div className="dialog-actions confirm-actions">
            <button type="button" className="button button-secondary" onClick={onDismiss}>Cancel</button>
            <button type="submit" className="button button-primary">Continue <ArrowRight size={17} aria-hidden="true" /></button>
          </div>
        </form>
      )}
    </ReflectionDialog>
  )
}
