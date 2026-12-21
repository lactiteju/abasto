import { createFileRoute } from '@tanstack/react-router'
import { auth } from '#/lib/auth'
import {
  corsHeaders,
  preflight,
} from '#/modules/store/server/mobile-api'

/** Adds the dev-only CORS headers (Expo web on localhost:8081); none in production. */
async function withCors(request: Request) {
  const response = await auth.handler(request)
  const headers = corsHeaders(request)
  if (Object.keys(headers).length === 0) return response
  const out = new Response(response.body, response)
  for (const [key, value] of Object.entries(headers)) out.headers.set(key, value)
  return out
}

export const Route = createFileRoute('/api/auth/$')({
  server: {
    handlers: {
      GET: ({ request }) => withCors(request),
      POST: ({ request }) => withCors(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
