import { useState } from 'react'
import type { ReactNode } from 'react'

import { X } from 'lucide-react'
import { Button } from '#/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table'
import { AssignWarehouseDialog } from '#/modules/access/components/assign-warehouse-dialog'
import { ConfirmUserDialog } from '#/modules/access/components/confirm-user-dialog'
import { CredentialsDialog } from '#/modules/access/components/credentials-dialog'
import { EditUserDialog } from '#/modules/access/components/edit-user-dialog'
import { ResetPasswordDialog } from '#/modules/access/components/reset-password-dialog'
import { UnassignWarehouseDialog } from '#/modules/access/components/unassign-warehouse-dialog'
import { useUserActions } from '#/modules/access/hooks/use-user-actions'
import { chipLabel, userRoleLabel } from '#/modules/access/lib/role-labels'
import type { ManagedUser } from '#/modules/access/services/access'
import type { Warehouse } from '#/modules/warehouses/services/warehouses'

type UsersSectionProps = {
  users: Array<ManagedUser>
  warehouses: Array<Warehouse>
  action?: ReactNode
}

const head =
  'h-auto bg-[#fcfaf8] px-[11px] py-[13px] text-xs font-semibold tracking-[0.35px] text-[#7d656d] md:px-3.5 md:py-[15px]'
const cell = 'border-t border-row-border px-[11px] py-[13px] md:px-3.5 md:py-4'

const rowButton =
  'h-auto min-h-[36px] rounded-[9px] border border-[#e8e1e3] bg-white px-3 py-1.5 text-[13px] font-[650] text-[#503f45] hover:bg-[#faf6f1]'

type UserDialog =
  | { kind: 'edit'; user: ManagedUser }
  | { kind: 'reset'; user: ManagedUser }
  | { kind: 'disable'; user: ManagedUser }
  | { kind: 'delete'; user: ManagedUser }
  | { kind: 'issued'; name: string; username: string; password: string }

export function UsersSection({
  users,
  warehouses,
  action,
}: UsersSectionProps) {
  const { unassign, updateUser, resetPassword, setDisabled, remove, pending } =
    useUserActions()
  const [dialog, setDialog] = useState<UserDialog | null>(null)
  const [removal, setRemoval] = useState<{
    userId: string
    userName: string
    warehouseId: string
    warehouseName: string
  } | null>(null)

  async function confirmRemoval() {
    if (!removal) return
    const result = await unassign({
      userId: removal.userId,
      warehouseId: removal.warehouseId,
    })
    if (result) setRemoval(null)
  }

  async function saveEdit(
    target: ManagedUser,
    fields: { name: string; username: string },
  ) {
    if (await updateUser({ userId: target.id, ...fields })) setDialog(null)
  }

  async function saveReset(target: ManagedUser, password: string) {
    if (!(await resetPassword({ userId: target.id, password }))) return
    setDialog({
      kind: 'issued',
      name: target.name,
      username: target.username ?? target.email ?? '',
      password,
    })
  }

  async function confirmDisable(target: ManagedUser) {
    if (await setDisabled({ userId: target.id, disabled: true })) {
      setDialog(null)
    }
  }

  async function confirmDelete(target: ManagedUser) {
    if (await remove({ userId: target.id })) setDialog(null)
  }

  return (
    <section aria-labelledby="users-heading">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="users-heading" className="text-xl font-[650]">
          Usuarios
        </h2>
        {action}
      </div>
      <div className="w-full overflow-x-auto rounded-xl border border-[#f0eae3] bg-white">
        <Table className="text-[13px]">
          <TableHeader>
            <TableRow className="border-0 hover:bg-transparent">
              <TableHead className={head}>Nombre</TableHead>
              <TableHead className={head}>Usuario</TableHead>
              <TableHead className={head}>Rol</TableHead>
              <TableHead className={head}>Almacenes</TableHead>
              <TableHead className={head}>
                <span className="sr-only">Acciones</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((member) => (
              <TableRow key={member.id}>
                <TableCell className={`${cell} font-semibold`}>
                  {member.name}
                  {member.disabled ? (
                    <span className="ml-2 rounded-full bg-[#f3e3e0] px-2 py-0.5 text-xs font-semibold text-[#a1372e]">
                      Desactivado
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className={cell}>
                  {member.username ?? member.email}
                </TableCell>
                <TableCell className={cell}>
                  {userRoleLabel(member.role)}
                </TableCell>
                <TableCell className={cell}>
                  {member.role === 'owner' ? (
                    <span className="text-ink-muted">Todos</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {member.assignments.map((assignment) => (
                        <span
                          key={assignment.warehouseId}
                          className="inline-flex items-center gap-1 rounded-full bg-[#f7f1ea] py-1 pr-1.5 pl-3 text-xs font-semibold"
                        >
                          {chipLabel(assignment)}
                          <button
                            type="button"
                            disabled={pending}
                            aria-label={`Quitar ${assignment.warehouseName} a ${member.name}`}
                            className="rounded-full p-0.5 hover:bg-[#ded6e4]"
                            onClick={() =>
                              setRemoval({
                                userId: member.id,
                                userName: member.name,
                                warehouseId: assignment.warehouseId,
                                warehouseName: assignment.warehouseName,
                              })
                            }
                          >
                            <X size={13} aria-hidden />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </TableCell>
                <TableCell className={`${cell} text-right`}>
                  {member.role === 'owner' ? null : (
                    <div className="flex flex-wrap justify-end gap-2">
                      <AssignWarehouseDialog
                        userId={member.id}
                        userName={member.name}
                        warehouses={warehouses}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        className={rowButton}
                        onClick={() =>
                          setDialog({ kind: 'edit', user: member })
                        }
                      >
                        Editar
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className={rowButton}
                        onClick={() =>
                          setDialog({ kind: 'reset', user: member })
                        }
                      >
                        Contraseña
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={pending}
                        className={rowButton}
                        onClick={() =>
                          member.disabled
                            ? void setDisabled({
                                userId: member.id,
                                disabled: false,
                              })
                            : setDialog({ kind: 'disable', user: member })
                        }
                      >
                        {member.disabled ? 'Reactivar' : 'Desactivar'}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className={`${rowButton} border-transparent text-[#a1372e] hover:bg-[#f3e3e0]`}
                        onClick={() =>
                          setDialog({ kind: 'delete', user: member })
                        }
                      >
                        Eliminar
                      </Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {dialog?.kind === 'edit' ? (
        <EditUserDialog
          name={dialog.user.name}
          username={dialog.user.username}
          pending={pending}
          onSave={(fields) => void saveEdit(dialog.user, fields)}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'reset' ? (
        <ResetPasswordDialog
          userName={dialog.user.name}
          pending={pending}
          onSave={(password) => void saveReset(dialog.user, password)}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'disable' ? (
        <ConfirmUserDialog
          title={`¿Desactivar a ${dialog.user.name}?`}
          description="No podrá entrar y se cerrarán sus sesiones. Puedes reactivarlo cuando quieras."
          confirmLabel="Desactivar"
          keepLabel="Conservar activo"
          pending={pending}
          onConfirm={() => void confirmDisable(dialog.user)}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'delete' ? (
        <ConfirmUserDialog
          title={`¿Eliminar a ${dialog.user.name}?`}
          description="Se borra la cuenta para siempre. Si ya tiene historial no se puede eliminar; en ese caso desactívala."
          confirmLabel="Eliminar usuario"
          keepLabel="Conservar usuario"
          pending={pending}
          onConfirm={() => void confirmDelete(dialog.user)}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'issued' ? (
        <CredentialsDialog
          title="Contraseña restablecida"
          userName={dialog.name}
          username={dialog.username}
          password={dialog.password}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {removal ? (
        <UnassignWarehouseDialog
          userName={removal.userName}
          warehouseName={removal.warehouseName}
          pending={pending}
          onConfirm={() => void confirmRemoval()}
          onClose={() => setRemoval(null)}
        />
      ) : null}
    </section>
  )
}
