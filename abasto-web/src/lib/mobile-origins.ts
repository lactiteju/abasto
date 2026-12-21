import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/** Used when `abasto-mobile/app.json` is not part of the deployment. */
const fallbackScheme = 'abastomobile'
const devOrigin = 'http://localhost:8081'

/** The mobile app's URL scheme, read from `abasto-mobile/app.json`. */
export function readMobileScheme(): string {
  for (const path of ['../abasto-mobile/app.json', 'abasto-mobile/app.json']) {
    try {
      const parsed = JSON.parse(readFileSync(resolve(path), 'utf8')) as {
        expo?: { scheme?: unknown }
        scheme?: unknown
      }
      const scheme = parsed.expo?.scheme ?? parsed.scheme
      if (typeof scheme === 'string' && scheme) return scheme
    } catch {
      // Not found from this working directory; try the next one.
    }
  }
  return fallbackScheme
}

/** Origins better-auth trusts for the mobile app (dev origin never in production). */
export function mobileTrustedOrigins(): Array<string> {
  const origins = [`${readMobileScheme()}://`]
  if (process.env.NODE_ENV !== 'production') origins.push(devOrigin)
  return origins
}
