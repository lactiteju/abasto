import { expo } from '@better-auth/expo'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APIError } from 'better-auth/api'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { username } from 'better-auth/plugins'
import { eq } from 'drizzle-orm'
import { mobileTrustedOrigins } from '#/lib/mobile-origins'
import {
  maxUsernameLength,
  minUsernameLength,
} from '#/modules/access/lib/username'
import { db } from '#/db'
import { account, session, user, verification } from '#/db/auth-schema'

export const minPasswordLength = 8
export const accountDisabledCode = 'ACCOUNT_DISABLED'

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: { user, session, account, verification },
  }),
  trustedOrigins: mobileTrustedOrigins(),
  emailAndPassword: {
    enabled: true,
    // Only the owner creates accounts (see modules/access/services/access.ts).
    disableSignUp: true,
    minPasswordLength,
  },
  user: {
    additionalFields: {
      role: { type: 'string', defaultValue: 'staff', input: false },
      disabled: { type: 'boolean', defaultValue: false, input: false },
    },
  },
  databaseHooks: {
    session: {
      create: {
        // Deactivated accounts cannot open a session by any sign-in method.
        before: async (created) => {
          const row = (
            await db
              .select({ disabled: user.disabled })
              .from(user)
              .where(eq(user.id, created.userId))
          ).at(0)
          if (row?.disabled) {
            throw APIError.from('FORBIDDEN', {
              code: accountDisabledCode,
              message: 'Account disabled',
            })
          }
        },
      },
    },
  },
  plugins: [
    username({
      minUsernameLength,
      maxUsernameLength,
    }),
    expo(),
    tanstackStartCookies(),
  ],
})
