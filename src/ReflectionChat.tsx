import { ArrowRight, BookOpen, Leaf, LockKeyhole, Share2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ReflectionDialog } from './ReflectionDialog'
import { ReflectionPreview } from './ReflectionPreview'
import { TakeawayDialog } from './TakeawayDialog'
import { demoReply, modes, validateMessage } from './reflection'
import type { OpeningCheckIn, ReflectionMessage } from './reflection'

interface ReflectionChatProps {
  opening: OpeningCheckIn
  onReset: () => void
  onSaveTakeaway: (body: string) => Promise<void>
}

export function ReflectionChat({ opening, onReset, onSaveTakeaway }: ReflectionChatProps) {
  const [messages, setMessages] = useState<ReflectionMessage[]>(() => [
    { role: 'user', text: opening.text }, demoReply(opening.mode, true),
  ])
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [ended, setEnded] = useState(false)
  const [modal, setModal] = useState<'preview' | 'takeaway' | 'clear' | null>(null)
  const [notice, setNotice] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const conversation = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => heading.current?.focus({ preventScroll: true }), [ended])
  useEffect(() => {
    const log = conversation.current
    if (log) log.scrollTop = log.scrollHeight
  }, [messages])

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const invalid = validateMessage(draft)
    setError(invalid)
    if (invalid) {
      input.current?.focus()
      return
    }
    setMessages([...messages, { role: 'user', text: draft.trim() }, demoReply(opening.mode, false)])
    setDraft('')
  }

  return (
    <section className="reflection-chat panel" aria-labelledby="chat-title">
      <div className="chat-top">
        <div>
          <p className="chat-kind"><LockKeyhole size={14} aria-hidden="true" /> Private chat <span>·</span> Demo mode</p>
          <h1 id="chat-title" ref={heading} tabIndex={-1}>{modes[opening.mode].label}</h1>
        </div>
        <div className="chat-controls">
          {!ended && <button className="button button-secondary" type="button" onClick={() => setEnded(true)}>End chat</button>}
          <button className="button button-secondary" type="button" onClick={() => setModal('clear')}>Clear chat</button>
        </div>
      </div>
      {opening.reference && (
        <details className="chat-reference">
          <summary>Threads reference</summary>
          <p>{opening.reference}</p>
        </details>
      )}

      <div className="chat-log" ref={conversation} role="log" aria-label="Conversation" aria-relevant="additions" tabIndex={0}>
        <ol>
          {messages.map((message, index) => (
            <li key={index} className={`chat-turn chat-${message.role}`}>
              {message.role === 'assistant' && <span className="chat-avatar"><Leaf size={17} aria-hidden="true" /></span>}
              <div>
                <p className="chat-speaker">{message.role === 'user' ? 'You' : 'Tree Hole · Synthetic demo'}</p>
                <p className="chat-text">{message.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      {ended ? (
        <div className="chat-ended">
          <p role="status">Chat ended. This conversation stays in this tab until you clear it or start another check-in.</p>
          <button type="button" className="button button-primary" onClick={onReset}>Start another check-in</button>
        </div>
      ) : (
        <form className="chat-form" onSubmit={send}>
          <label className="reflection-label" htmlFor="chat-reply">Your message</label>
          <div className="chat-reply">
            <textarea id="chat-reply" className="reflection-field reflection-area" ref={input} rows={2}
              value={draft} onChange={(event) => { setDraft(event.target.value); setError('') }}
              autoComplete="off" spellCheck={false}
              placeholder="Write what’s on your mind…" aria-invalid={Boolean(error)} />
            <button type="submit" className="button button-primary">Send <ArrowRight size={17} aria-hidden="true" /></button>
          </div>
          {error && <p className="inline-error" role="alert">{error}</p>}
        </form>
      )}
      <div className="chat-footer">
        <button type="button" className="button button-secondary" onClick={() => setModal('takeaway')}>
          <BookOpen size={17} aria-hidden="true" /> Save a takeaway
        </button>
        <button type="button" className="button button-secondary" onClick={() => setModal('preview')}>
          <Share2 size={17} aria-hidden="true" /> Share preview
        </button>
        <span className="chat-notice" role="status">{notice}</span>
      </div>

      {modal === 'preview' && <ReflectionPreview messages={messages} onDismiss={() => setModal(null)} />}
      {modal === 'takeaway' && (
        <TakeawayDialog onDismiss={() => setModal(null)} onSave={async (body) => {
          await onSaveTakeaway(body)
          setNotice('Takeaway saved to Journal.')
        }} />
      )}
      {modal === 'clear' && (
        <ReflectionDialog title="Clear this chat?" onDismiss={() => setModal(null)}>
          <p className="confirmation-copy">The conversation and Threads reference will be removed from this tab.</p>
          <div className="dialog-actions confirm-actions">
            <button type="button" className="button button-secondary" onClick={() => setModal(null)}>Keep chatting</button>
            <button type="button" className="button button-danger" onClick={onReset}>Clear chat</button>
          </div>
        </ReflectionDialog>
      )}
    </section>
  )
}
