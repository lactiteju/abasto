import { useRouter } from '@tanstack/react-router'
import { StarIcon, WarehouseIcon } from 'lucide-react'

import { NativeSelect } from '#/components/native-select'
import { Button } from '#/components/ui/button'
import { useActionRunner } from '#/hooks/use-action-runner'
import { hasWarehouseChoice } from '#/modules/warehouses/lib/warehouse-choice'
import { chooseWarehouseFn } from '#/modules/warehouses/server/active-warehouse'
import { setDefaultWarehouseFn } from '#/modules/warehouses/server/warehouses'
import type { WarehouseNav } from '#/modules/warehouses/types/warehouse-nav'

/**
 * The one place the active warehouse is chosen (topbar). A user with a single
 * warehouse just sees its name. Changing it stores the cookie, drops a
 * `?almacen=` deep link (it would win over the cookie) and reloads the loaders.
 */
export function WarehouseSwitcher({ nav }: { nav: WarehouseNav }) {
  const router = useRouter()
  const run = useActionRunner()
  const selected = nav.warehouses.find(({ id }) => id === nav.selectedId)
  if (!selected) return null

  const choose = (warehouseId: string) =>
    void run(() => chooseWarehouseFn({ data: { warehouseId } })).then(
      (done) =>
        // `run` already invalidated; the URL choice must go or it keeps winning.
        done &&
        router.navigate({
          to: '.',
          search: ((current: Record<string, unknown>) => {
            const { almacen: _almacen, ...rest } = current
            return rest
          }) as never,
        }),
    )

  return (
    <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#513f45]">
      <WarehouseIcon size={17} aria-hidden className="shrink-0 text-crumb" />
      {hasWarehouseChoice(nav.warehouses) ? (
        <NativeSelect
          aria-label="Almacén activo"
          value={selected.id}
          onChange={(event) => choose(event.target.value)}
          className="min-w-[130px] max-w-[200px]"
        >
          {nav.warehouses.map(({ id, name, isDefault }) => (
            <option key={id} value={id}>
              {name}
              {isDefault ? ' ★' : ''}
            </option>
          ))}
        </NativeSelect>
      ) : (
        <span className="font-[650] text-[#442460]">{selected.name}</span>
      )}
      {nav.canSetDefault && hasWarehouseChoice(nav.warehouses) && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={run.pending || selected.isDefault}
          aria-label={`Usar ${selected.name} como predeterminado`}
          title={
            selected.isDefault
              ? 'Almacén predeterminado'
              : 'Usar como predeterminado'
          }
          onClick={() =>
            void run(
              () => setDefaultWarehouseFn({ data: { id: selected.id } }),
              {
                success: `${selected.name} es ahora el almacén predeterminado.`,
              },
            )
          }
          className="text-[#9c898f] hover:text-[#3b2251]"
        >
          <StarIcon
            size={17}
            aria-hidden
            fill={selected.isDefault ? 'currentColor' : 'none'}
          />
        </Button>
      )}
    </div>
  )
}
