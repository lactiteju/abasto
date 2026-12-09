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
  listUsers,
  requireActor,
} from '#/modules/access/services/access'
import { cashSessions } from '#/modules/cash/db/schema'
import { customers } from '#/modules/customers/db/schema'
import {
  createCustomer,
  updateCustomer,
} from '#/modules/customers/services/customers'
import {
  deleteStoreAccess,
  getStoreAccess,
  grantStoreAccess,
  requireCustomer,
  setStoreAccessDisabled,
  setStoreAccessPassword,
} from '#/modules/store/services/store-access'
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

const access = { email: 'Tienda@Cliente.test ', password: 'cliente-123' }

async function setup() {
  await bootstrapOwner({
    name: 'Dueño',
    email: 'dueno@abasto.test',
    password: 'secreto-123',
  })
  const owner = await requireActor(
    await signIn('dueno@abasto.test', 'secreto-123'),
  )
  await createStaffUser(owner, {
    name: 'Beto',
    email: 'beto@abasto.test',
    password: 'secreto-456',
  })
  const staff = await requireActor(
    await signIn('beto@abasto.test', 'secreto-456'),
  )
  const warehouse = await createWarehouse(owner, { name: 'Tejupilco' })
  const customer = await createCustomer(owner, {
    warehouseId: warehouse.id,
    name: 'Abarrotes Luna',
  })
  return { owner, staff, customer, warehouse }
}

const linkedUserId = async (customerId: string) =>
  (
    await db
      .select({ userId: customers.userId })
      .from(customers)
      .where(eq(customers.id, customerId))
  )[0]?.userId ?? null

beforeEach(() => resetDatabase(db))

describe('grantStoreAccess', () => {
  test('the owner creates a customer account linked to the customer', async () => {
    const { owner, customer } = await setup()
    const granted = await grantStoreAccess(owner, {
      customerId: customer.id,
      ...access,
    })
    expect(granted).toEqual({
      username: null,
      email: 'tienda@cliente.test',
    })
    const userId = await linkedUserId(customer.id)
    expect(userId).not.toBeNull()
    const [row] = await db
      .select({ role: user.role, name: user.name })
      .from(user)
      .where(eq(user.id, userId!))
    expect(row).toEqual({ role: 'customer', name: 'Abarrotes Luna' })
    expect(await getStoreAccess(owner, customer.id)).toEqual({
      username: null,
      email: 'tienda@cliente.test',
      disabled: false,
    })
    const headers = await signIn('tienda@cliente.test', 'cliente-123')
    expect(await requireCustomer(headers)).toEqual({
      userId: userId!,
      customerId: customer.id,
      customerName: 'Abarrotes Luna',
    })
  })

  test('only the owner grants access', async () => {
    const { staff, customer } = await setup()
    await expectAppError(
      () => grantStoreAccess(staff, { customerId: customer.id, ...access }),
      'forbidden',
      'No tienes permiso para esta acción.',
    )
    expect(await linkedUserId(customer.id)).toBeNull()
  })

  test('a customer gets one account; duplicate emails are rejected', async () => {
    const { owner, customer } = await setup()
    await grantStoreAccess(owner, { customerId: customer.id, ...access })
    await expectAppError(
      () =>
        grantStoreAccess(owner, {
          customerId: customer.id,
          email: 'otra@cliente.test',
          password: 'cliente-123',
        }),
      'conflict',
      'Este cliente ya tiene acceso a la tienda.',
    )
    const other = await createCustomer(owner, {
      warehouseId: customer.warehouseId,
      name: 'Tienda Sol',
    })
    await expectAppError(
      () => grantStoreAccess(owner, { customerId: other.id, ...access }),
      'conflict',
      'Ya existe un usuario con ese correo.',
    )
    expect(await linkedUserId(other.id)).toBeNull()
  })

  test('validates the customer, email and password', async () => {
    const { owner, customer } = await setup()
    await expectAppError(
      () =>
        grantStoreAccess(owner, {
          customerId: '00000000-0000-4000-8000-000000000000',
          ...access,
        }),
      'not_found',
      'No encontramos ese cliente.',
    )
    await expectAppError(
      () =>
        grantStoreAccess(owner, {
          customerId: customer.id,
          email: 'sin-arroba',
          password: 'cliente-123',
        }),
      'invalid',
      'Escribe el nombre y un correo válido.',
    )
    await expectAppError(
      () =>
        grantStoreAccess(owner, {
          customerId: customer.id,
          email: 'a@b.test',
          password: 'corta',
        }),
      'invalid',
      'La contraseña debe tener al menos 8 caracteres.',
    )
    expect(await linkedUserId(customer.id)).toBeNull()
  })
})

describe('setStoreAccessPassword', () => {
  test('replaces the password and closes open sessions', async () => {
    const { owner, staff, customer } = await setup()
    await grantStoreAccess(owner, { customerId: customer.id, ...access })
    const old = await signIn('tienda@cliente.test', 'cliente-123')
    await expectAppError(
      () =>
        setStoreAccessPassword(staff, {
          customerId: customer.id,
          password: 'nueva-clave-1',
        }),
      'forbidden',
      'No tienes permiso para esta acción.',
    )
    await setStoreAccessPassword(owner, {
      customerId: customer.id,
      password: 'nueva-clave-1',
    })
    const userId = (await linkedUserId(customer.id))!
    expect(
      await db.select().from(session).where(eq(session.userId, userId)),
    ).toEqual([])
    await expectAppError(
      () => requireCustomer(old),
      'unauthorized',
      'Inicia sesión con tu cuenta de cliente.',
    )
    await expect(signIn('tienda@cliente.test', 'cliente-123')).rejects.toThrow()
    const fresh = await signIn('tienda@cliente.test', 'nueva-clave-1')
    expect((await requireCustomer(fresh)).customerId).toBe(customer.id)
  })

  test('requires an existing access and a long enough password', async () => {
    const { owner, customer } = await setup()
    await expectAppError(
      () =>
        setStoreAccessPassword(owner, {
          customerId: customer.id,
          password: 'nueva-clave-1',
        }),
      'not_found',
      'Este cliente aún no tiene acceso a la tienda.',
    )
    expect(await getStoreAccess(owner, customer.id)).toBeNull()
    await grantStoreAccess(owner, { customerId: customer.id, ...access })
    await expectAppError(
      () =>
        setStoreAccessPassword(owner, {
          customerId: customer.id,
          password: 'corta',
        }),
      'invalid',
      'La contraseña debe tener al menos 8 caracteres.',
    )
  })
})

describe('requireCustomer', () => {
  test('rejects anonymous, staff and owner sessions', async () => {
    await setup()
    const message = 'Inicia sesión con tu cuenta de cliente.'
    await expectAppError(
      () => requireCustomer(new Headers()),
      'unauthorized',
      message,
    )
    await expectAppError(
      async () =>
        requireCustomer(await signIn('beto@abasto.test', 'secreto-456')),
      'unauthorized',
      message,
    )
    await expectAppError(
      async () =>
        requireCustomer(await signIn('dueno@abasto.test', 'secreto-123')),
      'unauthorized',
      message,
    )
  })

  test('an inactive customer cannot use the store', async () => {
    const { owner, customer } = await setup()
    await grantStoreAccess(owner, { customerId: customer.id, ...access })
    const headers = await signIn('tienda@cliente.test', 'cliente-123')
    await updateCustomer(
      owner,
      customer.id,
      { active: false },
      customer.warehouseId,
    )
    await expectAppError(
      () => requireCustomer(headers),
      'forbidden',
      'Tu cuenta no está activa. Comunícate con el almacén.',
    )
  })
})

describe('customer accounts never reach staff access', () => {
  test('requireActor refuses a customer session', async () => {
    const { owner, customer } = await setup()
    await grantStoreAccess(owner, { customerId: customer.id, ...access })
    await expectAppError(
      async () =>
        requireActor(await signIn('tienda@cliente.test', 'cliente-123')),
      'forbidden',
      'Esta cuenta solo tiene acceso a la tienda.',
    )
  })

  test('customers are not listed or assignable as staff', async () => {
    const { owner, customer } = await setup()
    await grantStoreAccess(owner, { customerId: customer.id, ...access })
    const warehouse = await createWarehouse(owner, { name: 'Norte' })
    expect((await listUsers(owner)).map((u) => u.name)).toEqual([
      'Dueño',
      'Beto',
    ])
    await expectAppError(
      async () =>
        assignWarehouse(owner, {
          userId: (await linkedUserId(customer.id))!,
          warehouseId: warehouse.id,
          role: 'manager',
        }),
      'not_found',
      'No encontramos ese usuario o almacén.',
    )
  })
})

describe('store access by username', () => {
  const byName = { username: ' Tienda.Luna ', password: 'cliente-123' }

  test('the customer signs in with the username; the placeholder email stays hidden', async () => {
    const { owner, customer } = await setup()
    expect(
      await grantStoreAccess(owner, { customerId: customer.id, ...byName }),
    ).toEqual({ username: 'tienda.luna', email: null })
    expect(await getStoreAccess(owner, customer.id)).toEqual({
      username: 'tienda.luna',
      email: null,
      disabled: false,
    })
    const headers = await signInUsername('TIENDA.luna', 'cliente-123')
    expect((await requireCustomer(headers)).customerId).toBe(customer.id)
  })

  test('rejects an invalid username without creating the account', async () => {
    const { owner, customer } = await setup()
    await expectAppError(
      () =>
        grantStoreAccess(owner, {
          customerId: customer.id,
          username: 'ab',
          password: 'cliente-123',
        }),
      'invalid',
      'El usuario debe tener al menos 3 caracteres.',
    )
    expect(await linkedUserId(customer.id)).toBeNull()
  })

  test('deactivating blocks sign-in and sessions; reactivating restores access', async () => {
    const { owner, staff, customer } = await setup()
    await grantStoreAccess(owner, { customerId: customer.id, ...byName })
    const open = await signInUsername('tienda.luna', 'cliente-123')
    await expectAppError(
      () =>
        setStoreAccessDisabled(staff, {
          customerId: customer.id,
          disabled: true,
        }),
      'forbidden',
      'No tienes permiso para esta acción.',
    )
    await setStoreAccessDisabled(owner, {
      customerId: customer.id,
      disabled: true,
    })
    expect((await getStoreAccess(owner, customer.id))?.disabled).toBe(true)
    await expectAppError(
      () => requireCustomer(open),
      'unauthorized',
      'Inicia sesión con tu cuenta de cliente.',
    )
    expect((await signInByUsername('tienda.luna', 'cliente-123')).ok).toBe(
      false,
    )
    await setStoreAccessDisabled(owner, {
      customerId: customer.id,
      disabled: false,
    })
    const again = await signInUsername('tienda.luna', 'cliente-123')
    expect((await requireCustomer(again)).customerId).toBe(customer.id)
  })

  test('requireCustomer refuses a disabled account whose session survived', async () => {
    const { owner, customer } = await setup()
    await grantStoreAccess(owner, { customerId: customer.id, ...byName })
    const open = await signInUsername('tienda.luna', 'cliente-123')
    await db
      .update(user)
      .set({ disabled: true })
      .where(eq(user.id, (await linkedUserId(customer.id))!))
    await expectAppError(
      () => requireCustomer(open),
      'forbidden',
      'Tu cuenta no está activa. Comunícate con el almacén.',
    )
  })

  test('deactivating needs an existing access', async () => {
    const { owner, customer } = await setup()
    await expectAppError(
      () =>
        setStoreAccessDisabled(owner, {
          customerId: customer.id,
          disabled: true,
        }),
      'not_found',
      'Este cliente aún no tiene acceso a la tienda.',
    )
  })
})

describe('deleteStoreAccess', () => {
  test('removes the account and unlinks the customer, who can get a new one', async () => {
    const { owner, staff, customer } = await setup()
    await grantStoreAccess(owner, {
      customerId: customer.id,
      username: 'tienda.luna',
      password: 'cliente-123',
    })
    await expectAppError(
      () => deleteStoreAccess(staff, { customerId: customer.id }),
      'forbidden',
      'No tienes permiso para esta acción.',
    )
    const userId = (await linkedUserId(customer.id))!
    await deleteStoreAccess(owner, { customerId: customer.id })
    expect(await linkedUserId(customer.id)).toBeNull()
    expect(await db.select().from(user).where(eq(user.id, userId))).toEqual([])
    expect(await getStoreAccess(owner, customer.id)).toBeNull()
    await grantStoreAccess(owner, {
      customerId: customer.id,
      username: 'tienda.luna',
      password: 'cliente-456',
    })
    expect(await linkedUserId(customer.id)).not.toBeNull()
  })

  test('refuses when the account is referenced and keeps the link', async () => {
    const { owner, customer } = await setup()
    await grantStoreAccess(owner, {
      customerId: customer.id,
      username: 'tienda.luna',
      password: 'cliente-123',
    })
    const userId = (await linkedUserId(customer.id))!
    const warehouse = await createWarehouse(owner, { name: 'Norte' })
    // Any history row pointing at the account blocks deletion.
    await db.insert(cashSessions).values({
      warehouseId: warehouse.id,
      status: 'open',
      openingCents: 0,
      openedBy: userId,
    })
    await expectAppError(
      () => deleteStoreAccess(owner, { customerId: customer.id }),
      'conflict',
      'Esta cuenta tiene historial (movimientos, ventas o caja) y no se puede eliminar. Desactívala en su lugar.',
    )
    expect(await linkedUserId(customer.id)).toBe(userId)
  })

  test('needs an existing access', async () => {
    const { owner, customer } = await setup()
    await expectAppError(
      () => deleteStoreAccess(owner, { customerId: customer.id }),
      'not_found',
      'Este cliente aún no tiene acceso a la tienda.',
    )
  })
})
