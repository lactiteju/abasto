import { createFileRoute, redirect } from '@tanstack/react-router'

import { fromRepartos } from '#/modules/outings/lib/outing-links'

/** Old links; everything lives in /rutas now. */
export const Route = createFileRoute('/repartos')({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    almacen?: string
    vista?: string
    ruta?: string
  } => search,
  beforeLoad: ({ search }) => {
    throw redirect({
      to: '/rutas',
      search: fromRepartos(search),
      replace: true,
    })
  },
})
