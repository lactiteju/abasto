/** URL state of /rutas and the mapping of the old /repartos and /entregas links. */
import { parsePlanDate } from '#/modules/deliveries/lib/plan-view'

export type RutasView = 'salidas' | 'pedidos' | 'recorridos'

export type RutasSearch = {
  almacen?: string
  /** Absent = Salidas. */
  vista?: 'pedidos' | 'recorridos'
  /** Recorrido open in the Recorridos tab. */
  ruta?: string
  /** Delivery day of the Pedidos tab. */
  fecha?: string
  /** Outing selected on the Salidas map. */
  salida?: string
}

type Raw = Record<string, unknown>

const text = (value: unknown) =>
  typeof value === 'string' && value !== '' ? value : undefined

/** Only the params of the open tab survive. */
export function parseRutasSearch(search: Raw): RutasSearch {
  const almacen = text(search.almacen)
  const base = almacen ? { almacen } : {}
  if (search.vista === 'pedidos') {
    const fecha = parsePlanDate(search.fecha)
    return { ...base, vista: 'pedidos', ...(fecha ? { fecha } : {}) }
  }
  if (search.vista === 'recorridos') {
    const ruta = text(search.ruta)
    return { ...base, vista: 'recorridos', ...(ruta ? { ruta } : {}) }
  }
  const salida = text(search.salida)
  return { ...base, ...(salida ? { salida } : {}) }
}

export const tabSearch = (almacen: string | undefined, view: RutasView) =>
  parseRutasSearch({ almacen, vista: view })

export function fromRepartos(search: Raw): RutasSearch {
  return parseRutasSearch({
    almacen: search.almacen,
    vista: search.vista === 'rutas' ? 'recorridos' : undefined,
    ruta: search.ruta,
  })
}

export function fromEntregas(search: Raw): RutasSearch {
  const map = search.vista === 'mapa'
  return parseRutasSearch({
    almacen: search.almacen,
    vista: map ? undefined : 'pedidos',
    fecha: search.fecha,
    salida: search.run,
  })
}
