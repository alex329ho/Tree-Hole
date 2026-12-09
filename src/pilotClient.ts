import type { Locale } from './locale'
import type { ReflectionMessage, ReflectionMode } from './reflection'

class PilotRequestError extends Error {}

export function pilotErrorMessage(error: unknown) {
  return error instanceof PilotRequestError ? error.message : 'Pilot AI is unavailable. Try again in a moment.'
}

async function requireResponse(path: string, code: string, body?: string, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(18_000)
  let response: Response
  try {
    response = await fetch(path, {
      method: 'POST',
      mode: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { Authorization: `Bearer ${code}`, 'Content-Type': 'application/json' },
      referrerPolicy: 'same-origin',
      body,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
  } catch {
    throw new PilotRequestError(timeout.aborted ? 'Pilot AI took too long. Try again.' : 'Couldn’t reach pilot AI. Try again.')
  }
  if (response.ok) return response
  if (response.status === 401) {
    const data = await response.json().catch(() => null)
    throw new PilotRequestError(data?.code === 'sign_in_required'
      ? 'Sign in again to use pilot AI.'
      : 'This pilot access code didn’t work. Check it with your pilot organizer.')
  }
  if (response.status === 429) throw new PilotRequestError('The pilot request limit was reached. Wait a moment before trying again.')
  if (response.status === 504) throw new PilotRequestError('Pilot AI took too long. Try again.')
  throw new PilotRequestError('Pilot AI is unavailable. Try again in a moment.')
}

export async function checkPilotAccess(code: string) {
  await requireResponse('/api/reflection/access', code)
}

export async function requestPilotReply(code: string, mode: ReflectionMode, locale: Locale, messages: ReflectionMessage[], signal?: AbortSignal): Promise<ReflectionMessage> {
  const context = messages.slice(-11).map(({ role, text }) => ({ role, text }))
  const response = await requireResponse('/api/reflection', code, JSON.stringify({ mode, locale, messages: context }), signal)
  const data = await response.json().catch(() => null)
  if (typeof data?.text !== 'string' || !data.text.trim()) throw new PilotRequestError('Pilot AI returned an unusable reply. Try again.')
  return { role: 'assistant', text: data.text, immediateDanger: data.immediateDanger === true }
}
