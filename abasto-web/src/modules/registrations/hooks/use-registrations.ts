import { useActionRunner } from '#/hooks/use-action-runner'
import {
  approveRegistrationFn,
  rejectRegistrationFn,
} from '#/modules/registrations/server/registrations'

/** Approve/reject actions; the page reloads afterwards. */
export function useReviewRegistration() {
  const run = useActionRunner()
  return {
    pending: run.pending,
    approve: async (input: {
      id: string
      username: string
      password: string
      customerName?: string
    }) =>
      await run(() => approveRegistrationFn({ data: input }), {
        success: 'Solicitud aprobada. El cliente ya puede entrar.',
      }),
    reject: async (id: string, reason: string) =>
      (await run(() => rejectRegistrationFn({ data: { id, reason } }), {
        success: 'Solicitud rechazada.',
      })) !== undefined,
  }
}
