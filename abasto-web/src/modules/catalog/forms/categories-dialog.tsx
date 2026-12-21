import { PlusIcon } from 'lucide-react'
import { useState } from 'react'

import { CatalogButton } from '#/modules/catalog/components/catalog-button'
import { CatalogModal } from '#/modules/catalog/components/catalog-modal'
import { CategoryIconPicker } from '#/modules/catalog/forms/category-icon-picker'
import { CategoryList } from '#/modules/catalog/forms/category-list'
import { Field, TextInput } from '#/modules/catalog/forms/form-field'

import type { CatalogCategory } from '#/modules/catalog/lib/catalog-types'

type CategoriesDialogProps = {
  categories: ReadonlyArray<CatalogCategory>
  /** Each action resolves to the server message when it failed, or null. */
  onSubmit: (
    categoryId: string | undefined,
    draft: { name: string; icon: string },
  ) => Promise<string | null>
  onMove: (
    categoryId: string,
    direction: 'up' | 'down',
  ) => Promise<string | null>
  onDelete: (categoryId: string) => Promise<string | null>
  onClose: () => void
}

type Draft = { id?: string; name: string; icon: string }

export function CategoriesDialog({
  categories,
  onSubmit,
  onMove,
  onDelete,
  onClose,
}: CategoriesDialogProps) {
  const [draft, setDraft] = useState<Draft>()
  const [confirmingId, setConfirmingId] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  async function act(action: () => Promise<string | null>) {
    setFailure(null)
    setBusy(true)
    const message = await action()
    setBusy(false)
    setFailure(message)
    return message === null
  }

  function edit(next: Draft | undefined) {
    setFailure(null)
    setConfirmingId(undefined)
    setDraft(next)
  }

  async function save() {
    if (!draft) return
    const { id, name, icon } = draft
    if (await act(() => onSubmit(id, { name, icon }))) setDraft(undefined)
  }

  const error = failure && (
    <p role="alert" className="text-sm text-[#b42318]">
      {failure}
    </p>
  )

  return (
    <CatalogModal
      title={
        draft
          ? draft.id
            ? 'Editar categoría'
            : 'Nueva categoría'
          : 'Categorías'
      }
      description="Aparecen en este orden en la app de clientes. Las categorías sin productos no se muestran ahí."
      onClose={onClose}
    >
      {draft ? (
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault()
            void save()
          }}
        >
          <Field label="Nombre">
            <TextInput
              aria-label="Nombre de la categoría"
              value={draft.name}
              onChange={(event) =>
                setDraft({ ...draft, name: event.target.value })
              }
            />
          </Field>
          <div className="grid gap-[7px]">
            <span className="text-[13px] font-medium text-[#513f45]">
              Icono
            </span>
            <CategoryIconPicker
              value={draft.icon}
              onChange={(icon) => setDraft({ ...draft, icon })}
            />
          </div>
          {error}
          <div className="flex items-center justify-between gap-3 border-t border-[#f4eee8] pt-5">
            <CatalogButton type="button" onClick={() => edit(undefined)}>
              Volver
            </CatalogButton>
            <CatalogButton type="submit" tone="primary" disabled={busy}>
              {busy ? 'Guardando…' : 'Guardar categoría'}
            </CatalogButton>
          </div>
        </form>
      ) : (
        <>
          {categories.length === 0 ? (
            <p className="text-sm text-ink-faint">
              Aún no hay categorías. Crea la primera.
            </p>
          ) : (
            <CategoryList
              categories={categories}
              busy={busy}
              confirmingId={confirmingId}
              onMove={(id, direction) => void act(() => onMove(id, direction))}
              onEdit={edit}
              onAskDelete={setConfirmingId}
              onDelete={(id) => {
                setConfirmingId(undefined)
                void act(() => onDelete(id))
              }}
            />
          )}
          {error}
          <CatalogButton onClick={() => edit({ name: '', icon: 'other' })}>
            <PlusIcon className="size-4" />
            Nueva categoría
          </CatalogButton>
        </>
      )}
    </CatalogModal>
  )
}
