import { describe, expect, test } from 'bun:test'
import {
  internalEmail,
  isInternalEmail,
  normalizeUsername,
  usernameProblem,
  visibleEmail,
} from '#/modules/access/lib/username'

describe('usernameProblem', () => {
  test('accepts letters, digits, dot and underscore, ignoring case', () => {
    expect(usernameProblem('Ana_Lopez.1')).toBeNull()
  })

  test.each([
    ['', 'Escribe el usuario.'],
    ['  ', 'Escribe el usuario.'],
    ['ab', 'El usuario debe tener al menos 3 caracteres.'],
    ['a'.repeat(31), 'El usuario no puede pasar de 30 caracteres.'],
    [
      'ana lopez',
      'El usuario solo puede tener letras, números, punto y guion bajo.',
    ],
    [
      'ana@x',
      'El usuario solo puede tener letras, números, punto y guion bajo.',
    ],
  ])('rejects %p', (value, message) => {
    expect(usernameProblem(value)).toBe(message)
  })
})

describe('internal email', () => {
  test('is derived from the username and hidden from the UI', () => {
    const email = internalEmail(normalizeUsername(' Ana '))
    expect(email).toBe('ana@users.abasto.internal')
    expect(isInternalEmail(email)).toBe(true)
    expect(visibleEmail(email)).toBeNull()
    expect(visibleEmail('dueno@abasto.test')).toBe('dueno@abasto.test')
  })
})
