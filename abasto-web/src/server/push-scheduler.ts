/**
 * Nitro plugin: runs the push sweep every minute inside the server process.
 * Safe with several instances (outbox rows are deduped and claimed with
 * `skip locked`). Set `PUSH_SCHEDULER_DISABLED=true` to turn it off.
 */
import { definePlugin } from 'nitro'

const everyMs = 60_000

export default definePlugin((nitroApp) => {
  if (process.env.PUSH_SCHEDULER_DISABLED === 'true') return
  let running = false
  const timer = setInterval(() => {
    if (running) return
    running = true
    void import('#/modules/notifications/services/sweep')
      .then(({ sweepOrderPushes }) => sweepOrderPushes())
      .catch((error: unknown) => console.error('Push sweep failed', error))
      .finally(() => {
        running = false
      })
  }, everyMs)
  timer.unref()
  nitroApp.hooks.hook('close', () => clearInterval(timer))
})
