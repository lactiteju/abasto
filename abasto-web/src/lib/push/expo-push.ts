/**
 * Expo push sender. Real delivery only happens when `EXPO_PUSH_ENABLED=true`;
 * otherwise the sender just logs, so tests and local dev never touch the network.
 */
export type PushMessage = {
  to: string
  title: string
  body: string
  data: Record<string, string>
}

/** Outcome of one message; `error` is Expo's code, e.g. `DeviceNotRegistered`. */
export type PushTicket = { ok: true } | { ok: false; error: string }

export type PushSender = {
  /** One ticket per message, in order. Throws when the whole request failed. */
  send(messages: Array<PushMessage>): Promise<Array<PushTicket>>
}

export const expoPushUrl = 'https://exp.host/--/api/v2/push/send'
const batchSize = 100

const tokenPattern = /^Expo(nent)?PushToken\[[^\]\s]+\]$/
export const isExpoPushToken = (token: string) => tokenPattern.test(token)

type Env = Record<string, string | undefined>

/** Logs instead of sending. */
export const loggingSender: PushSender = {
  async send(messages) {
    for (const message of messages) {
      console.info(`[push:disabled] ${message.title} — ${message.body}`)
    }
    return messages.map(() => ({ ok: true as const }))
  },
}

/** HTTP sender for Expo's push service (`accessToken` is optional). */
export function createExpoSender(
  accessToken?: string,
  fetcher: typeof fetch = fetch,
): PushSender {
  return {
    async send(messages) {
      const tickets: Array<PushTicket> = []
      for (let start = 0; start < messages.length; start += batchSize) {
        const batch = messages.slice(start, start + batchSize)
        const response = await fetcher(expoPushUrl, {
          method: 'POST',
          headers: {
            accept: 'application/json',
            'content-type': 'application/json',
            ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
          },
          body: JSON.stringify(
            batch.map((m) => ({ ...m, sound: 'default', priority: 'high' })),
          ),
        })
        if (!response.ok) throw new Error(`Expo push HTTP ${response.status}`)
        const json = (await response.json()) as {
          data?: Array<{
            status: string
            details?: { error?: string }
            message?: string
          }>
        }
        if (!json.data || json.data.length !== batch.length) {
          throw new Error('Expo push returned an unexpected response')
        }
        for (const ticket of json.data) {
          tickets.push(
            ticket.status === 'ok'
              ? { ok: true }
              : {
                  ok: false,
                  error: ticket.details?.error ?? ticket.message ?? 'unknown',
                },
          )
        }
      }
      return tickets
    },
  }
}

export const isPushEnabled = (env: Env = process.env) =>
  env.EXPO_PUSH_ENABLED?.trim() === 'true'

let override: PushSender | null = null

/** Replaces the sender (tests only); pass `null` to restore the configured one. */
export const usePushSender = (sender: PushSender | null) => {
  override = sender
}

export function getPushSender(env: Env = process.env): PushSender {
  if (override) return override
  return isPushEnabled(env)
    ? createExpoSender(env.EXPO_ACCESS_TOKEN?.trim() || undefined)
    : loggingSender
}
