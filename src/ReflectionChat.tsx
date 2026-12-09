import { useLocale } from './locale'
import { ArrowRight, BookOpen, Leaf, LockKeyhole, Share2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ReflectionDialog } from './ReflectionDialog'
import { ReflectionPreview } from './ReflectionPreview'
import { TakeawayDialog } from './TakeawayDialog'
import { UrgentHelpButton } from './UrgentHelpButton'
import { pilotErrorMessage, requestPilotReply } from './pilotClient'
import { demoReply, modes, validateMessage } from './reflection'
import type { OpeningCheckIn, ReflectionMessage } from './reflection'

interface ReflectionChatProps {
  opening: OpeningCheckIn
  onReset: () => void
  onSaveTakeaway: (body: string) => Promise<void>
  onUrgentHelp: () => void
}

export function ReflectionChat({ opening, onReset, onSaveTakeaway, onUrgentHelp }: ReflectionChatProps) {
  const { locale, t } = useLocale()
  const [messages, setMessages] = useState<ReflectionMessage[]>(() => [
    { role: 'user', text: opening.text }, opening.pilot?.reply ?? demoReply(opening.mode, true, t),
  ])
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [ended, setEnded] = useState(false)
  const [modal, setModal] = useState<'preview' | 'takeaway' | 'clear' | null>(null)
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const conversation = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const inFlight = useRef<AbortController | null>(null)

  useLayoutEffect(() => heading.current?.focus({ preventScroll: true }), [ended])
  useEffect(() => () => inFlight.current?.abort(), [])
  useEffect(() => {
    const log = conversation.current
    if (log) log.scrollTop = log.scrollHeight
  }, [messages])

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) return
    const invalid = validateMessage(draft)
    setError(invalid)
    if (invalid) {
      input.current?.focus()
      return
    }
    const next: ReflectionMessage[] = [...messages, { role: 'user', text: draft }]
    if (!opening.pilot) {
      setMessages([...next, demoReply(opening.mode, false, t)])
      setDraft('')
      return
    }

    const controller = new AbortController()
    inFlight.current = controller
    setPending(true)
    try {
      const reply = await requestPilotReply(opening.pilot.code, opening.mode, locale, next, controller.signal)
      if (!controller.signal.aborted) {
        setMessages([...next, reply])
        setDraft('')
      }
    } catch (error) {
      if (!controller.signal.aborted) setError(pilotErrorMessage(error))
    } finally {
      inFlight.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }

  return (
    <section className="reflection-chat panel" aria-labelledby="chat-title">
      <div className="chat-top">
        <div>
          <p className="chat-kind"><LockKeyhole size={14} aria-hidden="true" />{t("Private chat")} <span>·</span> {opening.pilot ? t("Pilot AI") : t("Demo mode")}</p>
          <h1 id="chat-title" ref={heading} tabIndex={-1}>{t(modes[opening.mode].label)}</h1>
        </div>
        <div className="chat-controls">
          <UrgentHelpButton id="check-in-urgent-help" onClick={onUrgentHelp} />
          {!ended && <button className="button button-secondary" type="button" onClick={() => {
            inFlight.current?.abort()
            setEnded(true)
          }}>{t("End chat")}</button>}
          <button className="button button-secondary" type="button" onClick={() => setModal('clear')}>{t("Clear chat")}</button>
        </div>
      </div>
      {opening.reference && (
        <details className="chat-reference">
          <summary>{t("Threads reference")}</summary>
          <p>{opening.reference}</p>
        </details>
      )}

      <div className="chat-log" ref={conversation} role="log" aria-label={t("Conversation")} aria-relevant="additions" tabIndex={0}>
        <ol>
          {messages.map((message, index) => (
            <li key={index} className={`chat-turn chat-${message.role}`}>
              {message.role === 'assistant' && <span className="chat-avatar"><Leaf size={17} aria-hidden="true" /></span>}
              <div>
                <p className="chat-speaker">{message.role === 'user' ? t("You") : opening.pilot ? t("Tree Hole · AI reply") : t("Tree Hole · Synthetic demo")}</p>
                {message.immediateDanger && <p className="chat-speaker">{t("Immediate help")}</p>}
                <p className="chat-text">{message.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      {ended ? (
        <div className="chat-ended">
          <p role="status">{t("Chat ended. This conversation stays in this tab until you clear it or start another check-in.")}</p>
          <button type="button" className="button button-primary" onClick={onReset}>{t("Start another check-in")}</button>
        </div>
      ) : (
        <form className="chat-form" onSubmit={send} aria-busy={pending}>
          <label className="reflection-label" htmlFor="chat-reply">{t("Your message")}</label>
          <div className="chat-reply">
            <textarea id="chat-reply" className="reflection-field reflection-area" ref={input} rows={2}
              value={draft} onChange={(event) => { setDraft(event.target.value); setError('') }}
              autoComplete="off" spellCheck={false} readOnly={pending}
              aria-describedby={opening.pilot ? 'pilot-chat-note' : undefined}
              placeholder={t("Write what’s on your mind…")} aria-invalid={Boolean(error)} />
            <button type="submit" className="button button-primary" disabled={pending}>
              {pending ? t("Sending…") : opening.pilot ? t("Send to AI") : t("Send")} <ArrowRight size={17} aria-hidden="true" />
            </button>
          </div>
          {opening.pilot && <p className="reflection-note pilot-chat-note" id="pilot-chat-note">{t("Sending includes recent turns from this chat. Save a takeaway to keep it in Journal.")}</p>}
          {error && <p className="inline-error" role="alert">{t(error)}</p>}
        </form>
      )}
      <div className="chat-footer">
        <button type="button" className="button button-secondary" onClick={() => setModal('takeaway')}>
          <BookOpen size={17} aria-hidden="true" />{t("Save a takeaway")}
        </button>
        <button type="button" className="button button-secondary" onClick={() => setModal('preview')}>
          <Share2 size={17} aria-hidden="true" />{t("Share preview")}
        </button>
        <span className="chat-notice" role="status">{t(notice)}</span>
      </div>

      {modal === 'preview' && <ReflectionPreview messages={messages} onDismiss={() => setModal(null)} />}
      {modal === 'takeaway' && (
        <TakeawayDialog onDismiss={() => setModal(null)} onSave={async (body) => {
          await onSaveTakeaway(body)
          setNotice('Takeaway saved to Journal.')
        }} />
      )}
      {modal === 'clear' && (
        <ReflectionDialog title={t("Clear this chat?")} onDismiss={() => setModal(null)}>
          <p className="confirmation-copy">{t("The conversation and Threads reference will be removed from this tab.")}</p>
          <div className="dialog-actions confirm-actions">
            <button type="button" className="button button-secondary" onClick={() => setModal(null)}>{t("Keep chatting")}</button>
            <button type="button" className="button button-danger" onClick={onReset}>{t("Clear chat")}</button>
          </div>
        </ReflectionDialog>
      )}
    </section>
  )
}
