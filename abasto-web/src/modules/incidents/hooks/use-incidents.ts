import { useActionRunner } from '#/hooks/use-action-runner'
import { resolveIncidentFn } from '#/modules/incidents/server/incidents'

/** Resolve action; the page reloads afterwards. */
export function useResolveIncident() {
  const run = useActionRunner()
  return {
    pending: run.pending,
    resolve: async (
      id: string,
      resolution: 'Reposición' | 'Solo registro',
      note: string,
    ) =>
      (await run(() => resolveIncidentFn({ data: { id, resolution, note } }), {
        success: 'Incidencia resuelta.',
      })) !== undefined,
  }
}
