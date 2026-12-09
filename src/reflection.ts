import type { Translate } from './locale'

export const modes = {
  listen: { label: 'Listen', description: 'Make space for what you’re feeling.' },
  cool: { label: 'Help me cool down', description: 'Take a moment before reacting.' },
  rethink: { label: 'Help me rethink my reply', description: 'Find a clearer way to say it.' },
} as const

export type ReflectionMode = keyof typeof modes

export interface ReflectionMessage {
  role: 'user' | 'assistant'
  text: string
  immediateDanger?: boolean
}

export interface OpeningCheckIn {
  mode: ReflectionMode
  text: string
  reference: string
  pilot?: { code: string; reply: ReflectionMessage }
}

export const MESSAGE_LIMIT = 2000
export const REFLECTION_LIMIT = 500

export function validateMessage(text: string) {
  if (!text.trim()) return 'Enter some text to continue.'
  if (text.length > MESSAGE_LIMIT) return 'Keep your message to 2,000 characters or fewer.'
  return ''
}

export function isThreadsReference(text: string) {
  try {
    const url = new URL(text)
    return text.length <= 2048 && url.protocol === 'https:' && !url.port && !url.username && !url.password &&
      ['threads.com', 'www.threads.com', 'threads.net', 'www.threads.net'].includes(url.hostname)
  } catch {
    return false
  }
}

const demoReplies: Record<ReflectionMode, readonly [string, string]> = {
  listen: [
    'Take your time. What would you like someone to understand about what this felt like for you?',
    'You can leave the question of what to do next open for now. What part of this would you like to give a little more attention?',
  ],
  cool: [
    'Try setting the reply aside for a moment. What can wait until you feel ready to come back to it?',
    'If it helps, name what you’re feeling and one thing you can choose to do next. Stepping away is an option.',
  ],
  rethink: [
    'What do you want your reply to achieve? You might clarify what you meant, set a boundary, or decide to pause the exchange.',
    'Try saying the one thing you want the other person to understand in your own words. Focus on what you observed and what you’d like to happen next.',
  ],
}

export function demoReply(mode: ReflectionMode, firstTurn: boolean, t: Translate): ReflectionMessage {
  return { role: 'assistant', text: t(demoReplies[mode][firstTurn ? 0 : 1]) }
}
