import { PlusIcon } from 'lucide-react'
import { useState } from 'react'

import { PageHeading } from '#/components/page-heading'
import { ActionButton } from '#/modules/inventory/components/action-button'
import { RiderFileDialog } from '#/modules/riders/components/rider-file-dialog'
import { RidersCatalog } from '#/modules/riders/components/riders-catalog'
import { RiderAccessDialog } from '#/modules/riders/forms/rider-access-dialog'
import { RiderDialog } from '#/modules/riders/forms/rider-dialog'
import type {
  RiderDirectory,
  RiderDirectoryEntry,
} from '#/modules/riders/lib/rider-directory-view'

type Open =
  | { kind: 'new' }
  | { kind: 'edit' | 'access' | 'file'; rider: RiderDirectoryEntry }

/** Repartidores: who delivers for the warehouse, their access and history. */
export function RepartidoresPage({ directory }: { directory: RiderDirectory }) {
  const [open, setOpen] = useState<Open>()
  const close = () => setOpen(undefined)
  const { selectedId } = directory

  return (
    <>
      <PageHeading
        title="Repartidores"
        description="Quién reparte en este almacén, su acceso a la app y sus salidas."
        actions={
          directory.canManageRiders ? (
            <ActionButton
              tone="primary"
              onClick={() => setOpen({ kind: 'new' })}
            >
              <PlusIcon size={19} />
              Nuevo repartidor
            </ActionButton>
          ) : undefined
        }
      />
      {selectedId ? (
        <RidersCatalog
          riders={directory.riders}
          canEdit={directory.canManageRiders}
          canGrantAccess={directory.canGrantRiderAccess}
          onOpen={(rider) => setOpen({ kind: 'file', rider })}
          onEdit={(rider) => setOpen({ kind: 'edit', rider })}
          onAccess={(rider) => setOpen({ kind: 'access', rider })}
        />
      ) : (
        <p className="text-sm text-ink-muted">
          Aún no tienes almacenes asignados.
        </p>
      )}
      {selectedId && (open?.kind === 'new' || open?.kind === 'edit') && (
        <RiderDialog
          key={open.kind === 'edit' ? open.rider.id : 'new'}
          warehouseId={selectedId}
          rider={open.kind === 'edit' ? open.rider : undefined}
          onClose={close}
        />
      )}
      {open?.kind === 'access' && (
        <RiderAccessDialog
          key={open.rider.id}
          rider={open.rider}
          onClose={close}
        />
      )}
      {open?.kind === 'file' && (
        <RiderFileDialog
          key={open.rider.id}
          rider={open.rider}
          onClose={close}
        />
      )}
    </>
  )
}
