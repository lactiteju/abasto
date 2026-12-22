import { describe, expect, test } from 'bun:test'
import {
  fromEntregas,
  fromRepartos,
  parseRutasSearch,
  tabSearch,
} from '#/modules/outings/lib/outing-links'

describe('old links', () => {
  test('/repartos opens Salidas', () => {
    expect(fromRepartos({})).toEqual({})
    expect(fromRepartos({ almacen: 'w' })).toEqual({ almacen: 'w' })
  })

  test('/repartos?vista=rutas&ruta=X opens Recorridos', () => {
    expect(fromRepartos({ almacen: 'w', vista: 'rutas', ruta: 'X' })).toEqual({
      almacen: 'w',
      vista: 'recorridos',
      ruta: 'X',
    })
    expect(fromRepartos({ vista: 'rutas' })).toEqual({ vista: 'recorridos' })
    expect(fromRepartos({ ruta: 'X' })).toEqual({})
  })

  test('/entregas?fecha=D opens Pedidos, also without params', () => {
    expect(fromEntregas({ almacen: 'w', fecha: '2026-12-22' })).toEqual({
      almacen: 'w',
      vista: 'pedidos',
      fecha: '2026-12-22',
    })
    expect(fromEntregas({})).toEqual({ vista: 'pedidos' })
  })

  test('/entregas?vista=mapa&run=R selects the outing', () => {
    expect(
      fromEntregas({
        almacen: 'w',
        vista: 'mapa',
        run: 'R',
        fecha: '2026-12-22',
      }),
    ).toEqual({ almacen: 'w', salida: 'R' })
    expect(fromEntregas({ vista: 'mapa' })).toEqual({})
  })
})

describe('rutas search', () => {
  test('keeps only the params of its tab', () => {
    const all = {
      almacen: 'w',
      ruta: 'X',
      fecha: '2026-12-22',
      salida: 'R',
    }
    expect(parseRutasSearch(all)).toEqual({ almacen: 'w', salida: 'R' })
    expect(parseRutasSearch({ ...all, vista: 'pedidos' })).toEqual({
      almacen: 'w',
      vista: 'pedidos',
      fecha: '2026-12-22',
    })
    expect(parseRutasSearch({ ...all, vista: 'recorridos' })).toEqual({
      almacen: 'w',
      vista: 'recorridos',
      ruta: 'X',
    })
    expect(parseRutasSearch({ vista: 'pedidos', fecha: 'mañana' })).toEqual({
      vista: 'pedidos',
    })
    expect(parseRutasSearch({ vista: 'salidas', almacen: '' })).toEqual({})
  })

  test('changing tab drops the other params and keeps almacen', () => {
    expect(tabSearch('w', 'salidas')).toEqual({ almacen: 'w' })
    expect(tabSearch(undefined, 'recorridos')).toEqual({ vista: 'recorridos' })
    expect(tabSearch('w', 'pedidos')).toEqual({
      almacen: 'w',
      vista: 'pedidos',
    })
  })
})
