import { createFileRoute, redirect } from '@tanstack/react-router'

import { fromEntregas } from '#/modules/outings/lib/outing-links'

/** Old links; everything lives in /rutas now. */
export const Route = createFileRoute('/entregas')({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    almacen?: string
    vista?: string
    fecha?: string
    run?: string
  } => search,
  beforeLoad: ({ search }) => {
    throw redirect({
      to: '/rutas',
      search: fromEntregas(search),
      replace: true,
    })
  },
})
