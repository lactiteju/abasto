import {
  FileTextIcon,
  KeyRoundIcon,
  PencilIcon,
  PowerIcon,
  UserRoundIcon,
} from 'lucide-react'

import { RowActionsMenu } from '#/components/row-actions-menu'
import { StatusBadge } from '#/components/status-badge'
import { TextLink } from '#/modules/inventory/components/action-button'
import { EmptyPanel } from '#/modules/inventory/components/empty-panel'
import {
  ListBody,
  ListCell,
  ListHead,
  ListPanel,
  ListRow,
  ListTable,
} from '#/modules/inventory/components/list-panel'
import { useRiderActions } from '#/modules/riders/hooks/use-rider-actions'
import { outLabel } from '#/modules/riders/lib/rider-directory-view'
import type { RiderDirectoryEntry } from '#/modules/riders/lib/rider-directory-view'

type RidersCatalogProps = {
  riders: ReadonlyArray<RiderDirectoryEntry>
  /** Owner: edit and (de)activate. */
  canEdit: boolean
  /** Owner or warehouse manager: the rider's app access. */
  canGrantAccess: boolean
  onOpen: (rider: RiderDirectoryEntry) => void
  onEdit: (rider: RiderDirectoryEntry) => void
  onAccess: (rider: RiderDirectoryEntry) => void
}

const Muted = ({ children }: { children: string }) => (
  <span className="text-sm text-[#907e84]">{children}</span>
)

/** The warehouse's riders; the name and the row menu open each file. */
export function RidersCatalog({
  riders,
  canEdit,
  canGrantAccess,
  onOpen,
  onEdit,
  onAccess,
}: RidersCatalogProps) {
  const actions = useRiderActions()
  if (!riders.length) {
    return (
      <EmptyPanel
        icon={UserRoundIcon}
        title="Aún no hay repartidores"
        description="Los repartidores que se registren en este almacén aparecerán aquí."
      />
    )
  }
  return (
    <ListPanel>
      <ListTable>
        <ListHead>
          {[
            'Nombre',
            'Teléfono',
            'Estado',
            'Usuario de la app',
            'Recorrido habitual',
            'Salida',
            '',
          ]}
        </ListHead>
        <ListBody>
          {riders.map((rider) => {
            const out = outLabel(rider.out)
            return (
              <ListRow key={rider.id}>
                <ListCell>
                  <TextLink onClick={() => onOpen(rider)}>
                    {rider.name}
                  </TextLink>
                </ListCell>
                <ListCell>{rider.phone ?? <Muted>—</Muted>}</ListCell>
                <ListCell>
                  <StatusBadge tone={rider.active ? 'green' : 'gray'}>
                    {rider.active ? 'Activo' : 'Inactivo'}
                  </StatusBadge>
                </ListCell>
                <ListCell>
                  {rider.username ?? (
                    <Muted>
                      {rider.hasAccess ? 'Con acceso' : 'Sin acceso'}
                    </Muted>
                  )}
                </ListCell>
                <ListCell>
                  {rider.routes.length ? (
                    rider.routes.map(({ name }) => name).join(', ')
                  ) : (
                    <Muted>—</Muted>
                  )}
                </ListCell>
                <ListCell>
                  {out ? (
                    <StatusBadge tone="blue">{out}</StatusBadge>
                  ) : (
                    <Muted>Sin salida</Muted>
                  )}
                </ListCell>
                <ListCell>
                  <span className="flex justify-end">
                    <RowActionsMenu
                      label={`Acciones de ${rider.name}`}
                      items={[
                        {
                          key: 'file',
                          label: 'Ver ficha',
                          icon: <FileTextIcon className="size-4" />,
                          onSelect: () => onOpen(rider),
                        },
                        ...(canEdit
                          ? [
                              {
                                key: 'edit',
                                label: 'Editar datos',
                                icon: (
                                  <PencilIcon className="size-4 text-[#927981]" />
                                ),
                                onSelect: () => onEdit(rider),
                              },
                            ]
                          : []),
                        ...(canGrantAccess
                          ? [
                              {
                                key: 'access',
                                label: rider.hasAccess
                                  ? 'Acceso a la app'
                                  : 'Dar acceso a la app',
                                icon: <KeyRoundIcon className="size-4" />,
                                onSelect: () => onAccess(rider),
                              },
                            ]
                          : []),
                        ...(canEdit
                          ? [
                              {
                                key: 'active',
                                label: rider.active ? 'Desactivar' : 'Activar',
                                icon: <PowerIcon className="size-4" />,
                                destructive: rider.active,
                                disabled: actions.pending,
                                onSelect: () =>
                                  void actions.setActive(
                                    rider.id,
                                    !rider.active,
                                  ),
                              },
                            ]
                          : []),
                      ]}
                    />
                  </span>
                </ListCell>
              </ListRow>
            )
          })}
        </ListBody>
      </ListTable>
    </ListPanel>
  )
}
