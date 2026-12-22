import { describe, expect, test } from 'bun:test'
import { primaryNav, secondaryNav } from '#/config/navigation'

const ownerOnlyPaths = () =>
  [...primaryNav, ...secondaryNav]
    .filter((item) => item.ownerOnly)
    .map((item) => item.to)

describe('navigation', () => {
  test('Almacenes is shown only to the owner', () => {
    expect(ownerOnlyPaths()).toContain('/almacenes')
  })

  test('Configuración stays owner-only and the daily pages stay open to staff', () => {
    expect(ownerOnlyPaths()).toEqual(['/almacenes', '/configuracion'])
  })

  test('Repartidores and Rutas replace Repartos and Entregas, for owner and staff', () => {
    const labels = primaryNav.map(({ label }) => label)
    expect(labels).toContain('Repartidores')
    expect(labels).toContain('Rutas')
    expect(labels).not.toContain('Repartos')
    expect(labels).not.toContain('Entregas')
    expect(ownerOnlyPaths()).not.toContain('/repartidores')
    expect(ownerOnlyPaths()).not.toContain('/rutas')
  })
})
