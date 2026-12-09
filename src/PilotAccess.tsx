import { useLocale } from './locale'
import { LockKeyhole } from 'lucide-react'
import { useId, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { checkPilotAccess, pilotErrorMessage } from './pilotClient'

interface PilotAccessProps {
  authorized: boolean
  selected: boolean
  onUnlock: (code: string) => void
  onChange: (selected: boolean) => void
}

export function PilotAccess({ authorized, selected, onUnlock, onChange }: PilotAccessProps) {
  const { t } = useLocale()
  const [code, setCode] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const id = useId()

  async function unlock() {
    if (pending) return
    const candidate = code.trim().toLowerCase()
    if (!/^[0-9a-f]{64}$/.test(candidate)) {
      setError('Enter the access code from your pilot invitation.')
      return
    }
    setPending(true)
    setError('')
    try {
      await checkPilotAccess(candidate)
      setCode('')
      onUnlock(candidate)
    } catch (error) {
      setError(pilotErrorMessage(error))
    } finally {
      setPending(false)
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void unlock()
    }
  }

  return (
    <details className="check-in-reference pilot-access">
      <summary><LockKeyhole size={16} aria-hidden="true" />{t("Invited pilot")}</summary>
      {authorized ? (
        <label className="pilot-switch">
          <input type="checkbox" checked={selected} onChange={(event) => onChange(event.target.checked)} />{t("Use pilot AI for this check-in")}
        </label>
      ) : (
        <>
          <label htmlFor={id} className="reflection-label">{t("Pilot access code")}</label>
          <div className="pilot-unlock">
            <input id={id} type="password" className="reflection-field" autoComplete="off" spellCheck={false}
              value={code} onChange={(event) => { setCode(event.target.value); setError('') }} onKeyDown={onKeyDown} />
            <button type="button" className="button button-secondary" disabled={pending} onClick={unlock}>
              {pending ? t("Checking…") : t("Unlock AI")}
            </button>
          </div>
          {error && <p className="inline-error" role="alert">{t(error)}</p>}
        </>
      )}
    </details>
  )
}
