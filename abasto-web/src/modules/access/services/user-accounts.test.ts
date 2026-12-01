import { beforeEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { session, user } from '#/db/auth-schema'
import { resetDatabase } from '#/db/testing'
import { AppError } from '#/lib/errors'
import {
  signIn,
  signInByUsername,
  signInUsername,
} from '#/modules/access/lib/testing'
import {
  assignWarehouse,
  bootstrapOwner,
  createStaffUser,
  deleteStaffUser,
  listUsers,
  requireActor,
  resetStaffPassword,
  setStaffDisabled,
  updateStaffUser,
} from '#/modules/access/services/access'
import { cashSessions } from '#/modules/cash/db/schema'
import { createWarehouse } from '#/modules/warehouses/services/warehouses'

async function expectAppError(
  run: () => Promise<unknown>,
  code: AppError['code'],
  message: string,
) {
  let error: unknown
  try {
    await run()
  } catch (caught) {
    error = caught
  }
  expect(error).toBeInstanceOf(AppError)
  expect((error as AppError).code).toBe(code)
  expect((error as AppError).message).toBe(message)
}

async function setup() {
  const ownerUser = await bootstrapOwner({
    name: 'Dueño',
    email: 'dueno@abasto.test',
    password: 'secreto-123',
  })
  const owner = await requireActor(
    await signIn('dueno@abasto.test', 'secreto-123'),
  )
  const staffUser = await createStaffUser(owner, {
    name: 'Ana',
    username: ' Ana.Lopez ',
    password: 'secreto-456',
  })
  return { owner, ownerUser, staffUser }
}

beforeEach(() => resetDatabase(db))

describe('createStaffUser by username', () => {
  test('signs in with the username, any case, and hides the placeholder email', async () => {
    const { owner, staffUser } = await setup()
    expect(staffUser.username).toBe('ana.lopez')
    const headers = await signInUsername('ANA.lopez', 'secreto-456')
    const actor = await requireActor(headers)
    expect(actor.role).toBe('staff')
    const listed = (await listUsers(owner)).find((u) => u.id === staffUser.id)
    expect(listed).toMatchObject({
      username: 'ana.lopez',
      email: null,
      disabled: false,
    })
  })

  test('the owner can still sign in by email', async () => {
    const { owner } = await setup()
    expect(owner.role).toBe('owner')
  })

  test('rejects invalid and duplicate usernames', async () => {
    const { owner } = await setup()
    await expectAppError(
      () =>
        createStaffUser(owner, {
          name: 'Beto',
          username: 'a b',
          password: 'secreto-456',
        }),
      'invalid',
      'El usuario solo puede tener letras, números, punto y guion bajo.',
    )
    await expectAppError(
      () =>
        createStaffUser(owner, {
          name: 'Beto',
          username: 'ANA.LOPEZ',
          password: 'secreto-456',
        }),
      'conflict',
      'Ya existe un usuario con ese nombre de usuario.',
    )
  })

  test('staff cannot create users', async () => {
    const { owner } = await setup()
    await createStaffUser(owner, {
      name: 'Beto',
      username: 'beto',
      password: 'secreto-789',
    })
    const staff = await requireActor(
      await signInUsername('beto', 'secreto-789'),
    )
    await expectAppError(
      () =>
        createStaffUser(staff, {
          name: 'X',
          username: 'xxx',
          password: 'secreto-789',
        }),
      'forbidden',
      'No tienes permiso para esta acción.',
    )
  })
})

describe('updateStaffUser', () => {
  test('renames the user and moves the sign-in to the new username', async () => {
    const { owner, staffUser } = await setup()
    await updateStaffUser(owner, {
      userId: staffUser.id,
      name: 'Ana López',
      username: 'analopez',
    })
    expect((await signInByUsername('ana.lopez', 'secreto-456')).ok).toBe(false)
    const actor = await requireActor(
      await signInUsername('analopez', 'secreto-456'),
    )
    expect(actor.userId).toBe(staffUser.id)
    const [row] = await db
      .select({ name: user.name, email: user.email })
      .from(user)
      .where(eq(user.id, staffUser.id))
    expect(row).toEqual({
      name: 'Ana López',
      email: 'analopez@users.abasto.internal',
    })
  })

  test('a taken username is a conflict and the owner is untouchable', async () => {
    const { owner, ownerUser, staffUser } = await setup()
    await createStaffUser(owner, {
      name: 'Beto',
      username: 'beto',
      password: 'secreto-789',
    })
    await expectAppError(
      () =>
        updateStaffUser(owner, {
          userId: staffUser.id,
          name: 'Ana',
          username: 'beto',
        }),
      'conflict',
      'Ya existe un usuario con ese nombre de usuario.',
    )
    await expectAppError(
      () =>
        updateStaffUser(owner, {
          userId: ownerUser.id,
          name: 'Dueño',
          username: 'dueno',
        }),
      'invalid',
      'La cuenta del dueño no se puede modificar desde aquí.',
    )
  })
})

describe('resetStaffPassword', () => {
  test('replaces the password and revokes every session', async () => {
    const { owner, staffUser } = await setup()
    const old = await signInUsername('ana.lopez', 'secreto-456')
    await resetStaffPassword(owner, {
      userId: staffUser.id,
      password: 'nueva-clave-1',
    })
    expect(
      await db.select().from(session).where(eq(session.userId, staffUser.id)),
    ).toEqual([])
    await expectAppError(
      () => requireActor(old),
      'unauthorized',
      'Inicia sesión para continuar.',
    )
    expect((await signInByUsername('ana.lopez', 'secreto-456')).ok).toBe(false)
    expect((await signInByUsername('ana.lopez', 'nueva-clave-1')).ok).toBe(true)
  })

  test('requires a long enough password', async () => {
    const { owner, staffUser } = await setup()
    await expectAppError(
      () => resetStaffPassword(owner, { userId: staffUser.id, password: 'x' }),
      'invalid',
      'La contraseña debe tener al menos 8 caracteres.',
    )
  })
})

describe('setStaffDisabled', () => {
  test('deactivating blocks sign-in and sessions; reactivating restores it', async () => {
    const { owner, staffUser } = await setup()
    const open = await signInUsername('ana.lopez', 'secreto-456')
    await setStaffDisabled(owner, { userId: staffUser.id, disabled: true })
    expect(
      await db.select().from(session).where(eq(session.userId, staffUser.id)),
    ).toEqual([])
    await expectAppError(
      () => requireActor(open),
      'unauthorized',
      'Inicia sesión para continuar.',
    )
    expect((await signInByUsername('ana.lopez', 'secreto-456')).ok).toBe(false)
    expect(
      (await listUsers(owner)).find((u) => u.id === staffUser.id),
    ).toMatchObject({
      disabled: true,
    })
    await setStaffDisabled(owner, { userId: staffUser.id, disabled: false })
    const actor = await requireActor(
      await signInUsername('ana.lopez', 'secreto-456'),
    )
    expect(actor.userId).toBe(staffUser.id)
  })

  test('requireActor refuses a disabled user whose session survived', async () => {
    const { owner, staffUser } = await setup()
    const open = await signInUsername('ana.lopez', 'secreto-456')
    await db
      .update(user)
      .set({ disabled: true })
      .where(eq(user.id, staffUser.id))
    await expectAppError(
      () => requireActor(open),
      'forbidden',
      'Tu cuenta está desactivada. Comunícate con el dueño.',
    )
    expect(owner.role).toBe('owner')
  })

  test('the owner cannot be deactivated', async () => {
    const { owner, ownerUser } = await setup()
    await expectAppError(
      () => setStaffDisabled(owner, { userId: ownerUser.id, disabled: true }),
      'invalid',
      'La cuenta del dueño no se puede modificar desde aquí.',
    )
  })
})

describe('deleteStaffUser', () => {
  test('deletes a user without history, including their assignments', async () => {
    const { owner, staffUser } = await setup()
    const warehouse = await createWarehouse(owner, { name: 'Norte' })
    await assignWarehouse(owner, {
      userId: staffUser.id,
      warehouseId: warehouse.id,
      role: 'manager',
    })
    await deleteStaffUser(owner, { userId: staffUser.id })
    expect((await listUsers(owner)).map((u) => u.name)).toEqual(['Dueño'])
    expect((await signInByUsername('ana.lopez', 'secreto-456')).ok).toBe(false)
  })

  test('refuses when history references the user and suggests deactivating', async () => {
    const { owner, staffUser } = await setup()
    const warehouse = await createWarehouse(owner, { name: 'Norte' })
    await assignWarehouse(owner, {
      userId: staffUser.id,
      warehouseId: warehouse.id,
      role: 'manager',
    })
    // A cash session opened by the user is append-only history that points at them.
    await db.insert(cashSessions).values({
      warehouseId: warehouse.id,
      status: 'open',
      openingCents: 0,
      openedBy: staffUser.id,
    })
    await expectAppError(
      () => deleteStaffUser(owner, { userId: staffUser.id }),
      'conflict',
      'Esta cuenta tiene historial (movimientos, ventas o caja) y no se puede eliminar. Desactívala en su lugar.',
    )
    expect((await listUsers(owner)).map((u) => u.name)).toContain('Ana')
  })

  test('the owner cannot be deleted and staff cannot delete', async () => {
    const { owner, ownerUser, staffUser } = await setup()
    await expectAppError(
      () => deleteStaffUser(owner, { userId: ownerUser.id }),
      'invalid',
      'La cuenta del dueño no se puede modificar desde aquí.',
    )
    const staff = await requireActor(
      await signInUsername('ana.lopez', 'secreto-456'),
    )
    await expectAppError(
      () => deleteStaffUser(staff, { userId: staffUser.id }),
      'forbidden',
      'No tienes permiso para esta acción.',
    )
  })
})
