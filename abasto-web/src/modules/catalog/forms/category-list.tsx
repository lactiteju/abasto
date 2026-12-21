import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react'

import { CatalogButton } from '#/modules/catalog/components/catalog-button'
import { categoryIconOf } from '#/modules/catalog/lib/category-icons'

import type { CatalogCategory } from '#/modules/catalog/lib/catalog-types'

const small = 'min-h-9 px-3 text-xs'

export const productCountText = (count: number) =>
  count === 1 ? '1 producto' : `${count} productos`

/** Categories in display order with their row actions. */
export function CategoryList({
  categories,
  busy,
  confirmingId,
  onMove,
  onEdit,
  onAskDelete,
  onDelete,
}: {
  categories: ReadonlyArray<CatalogCategory>
  busy: boolean
  /** Category waiting for the delete confirmation. */
  confirmingId?: string
  onMove: (id: string, direction: 'up' | 'down') => void
  onEdit: (category: CatalogCategory) => void
  onAskDelete: (id: string | undefined) => void
  onDelete: (id: string) => void
}) {
  return (
    <div className="grid gap-2.5">
      <ol className="divide-y divide-[#efe8e0] rounded-[10px] border border-[#efe8e0]">
        {categories.map((category, index) => {
          const { Icon, label } = categoryIconOf(category.icon)
          const { id, name, productCount } = category
          return (
            <li
              key={id}
              className="flex flex-wrap items-center justify-end gap-2 px-3.5 py-2.5"
            >
              <div className="flex min-w-40 flex-1 items-center gap-3">
                <Icon
                  className="size-5 shrink-0"
                  role="img"
                  aria-label={label}
                />
                <div className="min-w-0 flex-1">
                  <strong className="block truncate text-sm">{name}</strong>
                  <span className="block text-xs text-ink-faint">
                    {productCountText(productCount)}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <CatalogButton
                  className="min-h-9 px-2.5"
                  aria-label={`Subir ${name}`}
                  disabled={busy || index === 0}
                  onClick={() => onMove(id, 'up')}
                >
                  <ArrowUpIcon className="size-4" />
                </CatalogButton>
                <CatalogButton
                  className="min-h-9 px-2.5"
                  aria-label={`Bajar ${name}`}
                  disabled={busy || index === categories.length - 1}
                  onClick={() => onMove(id, 'down')}
                >
                  <ArrowDownIcon className="size-4" />
                </CatalogButton>
                {confirmingId === id ? (
                  <>
                    <CatalogButton
                      className={small}
                      onClick={() => onAskDelete(undefined)}
                    >
                      Cancelar
                    </CatalogButton>
                    <CatalogButton
                      tone="primary"
                      className={small}
                      disabled={busy}
                      onClick={() => onDelete(id)}
                    >
                      Sí, eliminar
                    </CatalogButton>
                  </>
                ) : (
                  <>
                    <CatalogButton
                      className={small}
                      aria-label={`Editar ${name}`}
                      onClick={() => onEdit(category)}
                    >
                      Editar
                    </CatalogButton>
                    <CatalogButton
                      className={small}
                      aria-label={`Eliminar ${name}`}
                      disabled={busy || productCount > 0}
                      onClick={() => onAskDelete(id)}
                    >
                      Eliminar
                    </CatalogButton>
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      {categories.some(({ productCount }) => productCount > 0) && (
        <p className="text-xs leading-[1.6] text-ink-faint">
          Una categoría no se puede eliminar mientras tenga productos: cámbialos
          antes a otra.
        </p>
      )}
    </div>
  )
}
