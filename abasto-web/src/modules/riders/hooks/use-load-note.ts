import { toast } from 'sonner'

import { noteFailureMessage } from '#/modules/counter/lib/note-failure'
import { buildLoadNote } from '#/modules/riders/lib/load-note'
import type { AssignmentDetail } from '#/modules/riders/services/assignment-reads'

/**
 * Downloads the «Nota de carga» PDF of an on-route assignment. Errors surface
 * as a toast. A plain function, so it still works after its dialog closed.
 */
export async function printLoadNote(
  assignment: AssignmentDetail,
  warehouseName: string,
  businessName: string,
) {
  try {
    const note = buildLoadNote(
      assignment,
      { business: businessName, warehouseName },
      new Date(),
    )
    const { downloadRemissionNote } =
      await import('#/modules/counter/lib/remission-note-pdf')
    await downloadRemissionNote(note)
  } catch (failure) {
    console.error('Nota PDF', failure)
    toast.error(noteFailureMessage(failure))
  }
}
