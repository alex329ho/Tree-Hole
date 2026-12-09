import { useEffect, useRef, useState } from 'react'
import { useLocale } from './locale'

type GuestSession = { signedIn: false; clientId: string; nonce: string }
type Session = GuestSession | { signedIn: true }
type SignInButton = {
  initialize(options: { client_id: string; nonce: string; callback: (value: { credential: string }) => void; use_fedcm_for_button: boolean }): void
  renderButton(parent: HTMLElement, options: { type: 'standard'; text: 'signin_with'; locale: string }): void
}

function googleButton() {
  return (window as Window & { google?: { accounts: { id: SignInButton } } }).google?.accounts.id
}

let loading: Promise<SignInButton> | undefined

function loadButton() {
  const current = googleButton()
  if (current) return Promise.resolve(current)
  if (loading) return loading
  loading = new Promise<SignInButton>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = () => {
      const button = googleButton()
      if (button) resolve(button)
      else reject(new Error('Google unavailable'))
    }
    script.onerror = () => {
      script.remove()
      reject(new Error('Google unavailable'))
    }
    document.head.append(script)
  }).catch((error: unknown) => {
    loading = undefined
    throw error
  })
  return loading
}

async function authRequest(path: string, options?: RequestInit) {
  const response = await fetch('/api/auth/' + path, {
    credentials: 'same-origin', cache: 'no-store', redirect: 'error',
    signal: AbortSignal.timeout(12_000), ...options,
  })
  if (!response.ok) throw new Error('Authentication request failed')
  return response
}

let sessionRequest: Promise<Session> | undefined

function sessionState() {
  sessionRequest ??= authRequest('session').then((response) => response.json() as Promise<Session>)
    .finally(() => { sessionRequest = undefined })
  return sessionRequest
}

export function GoogleSignIn({ onChange }: { onChange: (signedIn: boolean) => void }) {
  const { locale, t } = useLocale()
  const [session, setSession] = useState<Session>()
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [pending, setPending] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const callback = useRef(onChange)
  const initializedNonce = useRef('')
  const credentialPending = useRef(false)

  useEffect(() => { callback.current = onChange }, [onChange])

  useEffect(() => {
    let active = true
    void sessionState().then((value) => {
      if (!active) return
      setSession(value)
      callback.current(value.signedIn)
    }).catch(() => { if (active) setError('Google sign-in failed. Try again.') })
    return () => { active = false }
  }, [retry])

  useEffect(() => {
    const parent = container.current
    if (!session || session.signedIn || !parent) return
    let active = true
    void loadButton().then((button) => {
      if (!active) return
      if (initializedNonce.current !== session.nonce) {
        button.initialize({
          client_id: session.clientId, nonce: session.nonce, use_fedcm_for_button: true,
          callback: ({ credential }) => {
            if (credentialPending.current) return
            credentialPending.current = true
            setPending(true)
            void authRequest('google', {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ credential }),
            }).then(() => {
              setError('')
              setSession({ signedIn: true })
              callback.current(true)
            }).catch(() => {
              setError('Google sign-in failed. Try again.')
              setSession(undefined)
            }).finally(() => {
              credentialPending.current = false
              setPending(false)
            })
          },
        })
        initializedNonce.current = session.nonce
      }
      parent.replaceChildren()
      button.renderButton(parent, { type: 'standard', text: 'signin_with', locale: locale === 'en' ? 'en' : 'zh_HK' })
    }).catch(() => {
      if (active) {
        setError('Google sign-in failed. Try again.')
        setSession(undefined)
      }
    })
    return () => { active = false; parent.replaceChildren() }
  }, [locale, session])

  async function logout() {
    setPending(true)
    setError('')
    try {
      await authRequest('logout', { method: 'POST' })
      setSession(undefined)
      callback.current(false)
      setRetry((count) => count + 1)
    } catch {
      setError('Couldn’t sign out. Try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="auth-controls" aria-label={t('Google sign-in')} aria-busy={pending}>
      {session?.signedIn ? (
        <>
          <span>{t('Signed in')}</span>
          <button className="button button-secondary" type="button" onClick={logout} disabled={pending}>{t('Sign out')}</button>
        </>
      ) : (
        <>
          <p>{t('Sign in with Google to use pilot AI. Demo mode is available here.')}</p>
          <div ref={container} />
          {error && <button className="button button-secondary" type="button" disabled={pending} onClick={() => {
            setError('')
            setRetry((count) => count + 1)
          }}>{t('Try again')}</button>}
        </>
      )}
      {error && <p className="inline-error" role="alert">{t(error)}</p>}
    </section>
  )
}
