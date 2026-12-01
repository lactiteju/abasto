import { describe, expect, test } from 'bun:test'
import {
  accessText,
  storeAccessProblems,
} from '#/modules/customers/lib/store-access-text'

describe('accessText', () => {
  test('is the message the owner sends to the customer', () => {
    expect(accessText('ana.lopez', 'Xk7mQ2pw')).toBe(
      'Acceso a la tienda\nUsuario: ana.lopez\nContraseña: Xk7mQ2pw',
    )
  })
})

describe('storeAccessProblems', () => {
  test('grant asks for a valid username and a password, in Spanish', () => {
    expect(storeAccessProblems({ username: '', password: '' }, true)).toEqual([
      'Escribe el usuario.',
      'Escribe la contraseña (mínimo 8 caracteres).',
    ])
    expect(
      storeAccessProblems({ username: 'a b', password: 'abc' }, true),
    ).toEqual([
      'El usuario solo puede tener letras, números, punto y guion bajo.',
      'La contraseña debe tener al menos 8 caracteres.',
    ])
    expect(
      storeAccessProblems(
        { username: ' Ana.Lopez ', password: 'abcdefgh' },
        true,
      ),
    ).toEqual([])
  })

  test('changing the password does not ask for a username', () => {
    expect(storeAccessProblems({ username: '', password: '' }, false)).toEqual([
      'Escribe la contraseña (mínimo 8 caracteres).',
    ])
    expect(
      storeAccessProblems({ username: '', password: 'abcdefgh' }, false),
    ).toEqual([])
  })
})
