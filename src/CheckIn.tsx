import { useLocale } from './locale'
import { ArrowRight, Check, HeartHandshake, Link2, LockKeyhole, PenLine, Wind } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import forest from './assets/forest.webp'
import { PilotAccess } from './PilotAccess'
import { ReflectionChat } from './ReflectionChat'
import { ReflectionDialog } from './ReflectionDialog'
import { UrgentHelpButton } from './UrgentHelpButton'
import emergency from './emergency.json'
import { pilotErrorMessage, requestPilotReply } from './pilotClient'
import { isThreadsReference, MESSAGE_LIMIT, modes, validateMessage } from './reflection'
import type { OpeningCheckIn, ReflectionMode } from './reflection'

const modeIcons = { listen: HeartHandshake, cool: Wind, rethink: PenLine }
const modeOptions = Object.keys(modes) as ReflectionMode[]

interface CheckInProps {
  signedIn: boolean
  onSaveTakeaway: (body: string) => Promise<void>
}

export function CheckIn({ onSaveTakeaway, signedIn }: CheckInProps) {
  const { locale, t } = useLocale()
  const [opening, setOpening] = useState<OpeningCheckIn | null>(null)
  const [text, setText] = useState('')
  const [reference, setReference] = useState('')
  const [mode, setMode] = useState<ReflectionMode>('listen')
  const [invalid, setInvalid] = useState<{ field: 'text' | 'reference'; message: string } | null>(null)
  const [returned, setReturned] = useState(false)
  const [pilotCode, setPilotCode] = useState('')
  const [usePilot, setUsePilot] = useState(false)
  const [consent, setConsent] = useState<OpeningCheckIn | null>(null)
  const [starting, setStarting] = useState(false)
  const [pilotError, setPilotError] = useState('')
  const [helpOpen, setHelpOpen] = useState(false)
  const helpTrigger = useRef<Element | null>(null)
  const checkInHeading = useRef<HTMLHeadingElement>(null)
  const textInput = useRef<HTMLTextAreaElement>(null)
  const referenceInput = useRef<HTMLInputElement>(null)
  const referenceDetails = useRef<HTMLDetailsElement>(null)
  const initialCall = useRef<AbortController | null>(null)
  useEffect(() => () => initialCall.current?.abort(), [])
  const pilotEnabled = signedIn && document.querySelector('meta[name="tree-hole-pilot"]')?.getAttribute('content') === 'available'

  useLayoutEffect(() => {
    if (!opening && returned) checkInHeading.current?.focus()
  }, [opening, returned])

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const message = validateMessage(text)
    if (message) {
      setInvalid({ field: 'text', message })
      textInput.current?.focus()
      return
    }
    if (reference.trim() && !isThreadsReference(reference.trim())) {
      setInvalid({ field: 'reference', message: 'Enter a Threads link that starts with https://.' })
      if (referenceDetails.current) referenceDetails.current.open = true
      referenceInput.current?.focus()
      return
    }
    const next = { text, reference: reference.trim(), mode }
    if (pilotEnabled && usePilot && pilotCode) {
      setPilotError('')
      setConsent(next)
      return
    }
    openChat(next)
  }

  function openChat(next: OpeningCheckIn) {
    setOpening(next)
    setText('')
    setReference('')
    setInvalid(null)
    window.scrollTo(0, 0)
  }

  async function confirmPilot() {
    if (!consent || starting) return
    setStarting(true)
    setPilotError('')
    try {
      const controller = new AbortController()
      initialCall.current = controller
      const reply = await requestPilotReply(pilotCode, consent.mode, locale, [{ role: 'user', text: consent.text }], controller.signal)
      if (controller.signal.aborted) return
      openChat({ ...consent, pilot: { code: pilotCode, reply } })
      setConsent(null)
    } catch (error) {
      setPilotError(pilotErrorMessage(error))
    } finally {
      initialCall.current = null
      setStarting(false)
    }
  }

  function showHelp() {
    helpTrigger.current = document.activeElement
    setHelpOpen(true)
  }

  function closeHelp() {
    setHelpOpen(false)
    if (!helpTrigger.current?.isConnected) {
      requestAnimationFrame(() => document.getElementById('check-in-urgent-help')?.focus())
    }
  }

  const checkInForm = (
    <>
      <section className="hero reflection-hero" aria-labelledby="check-in-title">
        <img className="hero-image" src={forest} alt="" fetchPriority="high" />
        <div className="hero-copy">
          <h1 id="check-in-title" tabIndex={-1} ref={checkInHeading}>{t("Take a breath.")}</h1>
          <p>{t("A private space to reflect on something you wrote on Threads.")}</p>
        </div>
      </section>

      <form className="panel check-in-form" id="check-in-form" onSubmit={start} aria-labelledby="start-title" noValidate>
        <div className="check-in-grid">
          <div className="check-in-words">
            <div className="check-in-start-heading">
              <h2 id="start-title">{t("Start a private chat")}</h2>
              <UrgentHelpButton id="check-in-urgent-help" onClick={showHelp} />
            </div>
            <label className="reflection-label" htmlFor="check-in-words">{t("Your words")}</label>
            <div className="entry-input">
              <textarea id="check-in-words" ref={textInput} rows={5} value={text} aria-describedby="opening-count"
                aria-invalid={invalid?.field === 'text'} placeholder={t("Type or paste something you wrote…")}
                autoComplete="off" spellCheck={false}
                onChange={(event) => { setText(event.target.value); setInvalid(null) }} />
              <div className="input-meta" id="opening-count">{text.length.toLocaleString('en')} / {MESSAGE_LIMIT.toLocaleString('en')} {t("characters")}</div>
            </div>
            {invalid?.field === 'text' && <p className="inline-error" role="alert">{t(invalid.message)}</p>}
            <details className="check-in-reference" ref={referenceDetails}>
              <summary><Link2 size={17} aria-hidden="true" />{t("Add a Threads link")} <span>{t("(optional)")}</span></summary>
              <label htmlFor="check-in-reference" className="reflection-label">{t("Threads link")}</label>
              <input id="check-in-reference" ref={referenceInput} type="url" inputMode="url" className="reflection-field"
                aria-describedby="reference-note" aria-invalid={invalid?.field === 'reference'} value={reference}
                autoComplete="off" spellCheck={false}
                placeholder="https://www.threads.com/…" onChange={(event) => { setReference(event.target.value); setInvalid(null) }} />
              <p id="reference-note" className="reflection-note">{t("This reference stays in this tab.")}</p>
              {invalid?.field === 'reference' && <p className="inline-error" role="alert">{t(invalid.message)}</p>}
            </details>
            {pilotEnabled && (
              <PilotAccess authorized={Boolean(pilotCode)} selected={usePilot} onChange={setUsePilot} onUnlock={(code) => {
                setPilotCode(code)
                setUsePilot(true)
              }} />
            )}
          </div>

          <fieldset className="check-in-modes">
            <legend>{t("How would you like support?")}</legend>
            {modeOptions.map((key) => {
              const Icon = modeIcons[key]
              return (
                <label className="mode-choice" key={key}>
                  <input className="visually-hidden" name="reflection-mode" type="radio" value={key}
                    checked={mode === key} onChange={() => setMode(key)} />
                  <span className="mode-icon"><Icon size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                  <span className="mode-copy"><strong>{t(modes[key].label)}</strong><span>{t(modes[key].description)}</span></span>
                  {mode === key && <Check className="mode-check" size={17} aria-hidden="true" />}
                </label>
              )
            })}
          </fieldset>
        </div>

        <div className="check-in-footer">
          <p className="reflection-note">
            <LockKeyhole size={16} aria-hidden="true" />
            <span>{usePilot ? t("Pilot AI sends text to OpenAI after you confirm.") : t("Demo mode uses synthetic replies. Your conversation stays in this tab.")}</span>
          </p>
          <button type="submit" className="button button-primary">{t("Start private chat")} <ArrowRight size={18} aria-hidden="true" /></button>
        </div>
      </form>
    </>
  )

  return (
    <>
      {opening ? (
        <ReflectionChat opening={opening} onSaveTakeaway={onSaveTakeaway} onUrgentHelp={showHelp} onReset={() => {
          setOpening(null)
          setReturned(true)
        }} />
      ) : checkInForm}
      {consent && (
        <ReflectionDialog title={t("Send to OpenAI?")} busy={starting} onDismiss={() => setConsent(null)}>
          <p className="confirmation-copy">{t("OpenAI receives the text below to generate a reply. If you send another message, it receives that message and recent turns from this chat for context.")}
          </p>
          <div className="reflection-quote" aria-label={t("Text to send")}>{consent.text}</div>
          <p className="reflection-note">{t("Your Threads link and journal stay in this browser. OpenAI applies its API data retention policy.")}</p>
          {pilotError && <p className="inline-error" role="alert">{t(pilotError)}</p>}
          <div className="dialog-actions confirm-actions">
            <UrgentHelpButton onClick={showHelp} />
            <button type="button" className="button button-secondary" disabled={starting} onClick={() => setConsent(null)}>{t("Cancel")}</button>
            <button type="button" className="button button-primary" disabled={starting} onClick={confirmPilot}>
              {starting ? t("Sending…") : t("Send to OpenAI")}
            </button>
          </div>
        </ReflectionDialog>
      )}
      {helpOpen && (
        <ReflectionDialog title={t("Get urgent help")} onDismiss={closeHelp}>
          <p className="confirmation-copy">{emergency[locale].immediateHelp}</p>
          <div className="dialog-actions confirm-actions">
            <button type="button" className="button button-secondary" onClick={closeHelp}>{t("Close")}</button>
          </div>
        </ReflectionDialog>
      )}
    </>
  )
}
