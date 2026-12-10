export const isMediaId = (value) => typeof value === 'string' && /^\d{1,30}$/.test(value)

export function createThreadsClient({ accountId, accountHandle, accessToken, fetcher }) {
  async function graph(path, params, signal, method = 'GET') {
    const url = new URL(path, 'https://graph.threads.com')
    const headers = { Authorization: `Bearer ${accessToken}` }
    const form = new URLSearchParams(params)
    if (method === 'GET') url.search = form.toString()
    const response = await fetcher(url, {
      method, headers, signal, redirect: 'error', ...(method === 'POST' && { body: form }),
    })
    if (!response.ok) throw new Error('Threads request failed')
    const result = await response.json()
    if (!result || result.error) throw new Error('Invalid Threads response')
    return result
  }

  async function findMention(mediaId) {
    const signal = AbortSignal.timeout(4000)
    const params = { fields: 'id,username,permalink', limit: '50' }
    for (let page = 0; page < 4; page++) {
      const result = await graph(`/${accountId}/mentions`, params, signal)
      if (!Array.isArray(result.data)) throw new Error('Invalid mentions response')
      const match = result.data.find((item) => item?.id === mediaId)
      if (match) return match
      if (!result.paging?.next) return null
      const after = result.paging.cursors?.after
      if (typeof after !== 'string' || !after || after === params.after) break
      params.after = after
    }
    throw new Error('Mention lookup did not reach the end of the result set')
  }

  async function verifyAccount() {
    const me = await graph('/me', { fields: 'id,username' }, AbortSignal.timeout(4000))
    if (me.id !== accountId || me.username?.toLowerCase() !== accountHandle) throw new Error('Threads account mismatch')
  }

  async function createReply(mediaId, text) {
    const result = await graph(`/${accountId}/threads`, {
      media_type: 'TEXT', reply_to_id: mediaId, text,
    }, AbortSignal.timeout(5000), 'POST')
    if (!isMediaId(result.id)) throw new Error('Missing Threads container ID')
    return result.id
  }

  async function publishReply(containerId) {
    const result = await graph(`/${accountId}/threads_publish`, {
      creation_id: containerId,
    }, AbortSignal.timeout(5000), 'POST')
    if (!isMediaId(result.id)) throw new Error('Missing Threads reply ID')
    return result.id
  }

  return { findMention, verifyAccount, createReply, publishReply }
}
