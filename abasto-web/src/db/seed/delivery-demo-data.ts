/**
 * Data of the delivery demo (development only): where each warehouse is, its
 * distance rings, the customers with store access and a delivery pin, and the
 * riders with app logins and their habitual routes. Warehouse names match the
 * dev seed; `Centro` (the name used in older dev databases) is an alias of
 * Tejupilco so the add-on can also run there.
 */

export type DemoPoint = { latitude: number; longitude: number }

export type DemoCustomer = {
  /** Store login (also the key to find the account again). */
  username: string
  name: string
  contact: string
  phone: string
  /** Shop address saved in the customer record. */
  address: string
  /** Delivery pin: the address the customer types in the app. */
  delivery: DemoPoint & { address: string }
  /** Places a pending delivery order at seed time; false leaves the customer free to order from the app. */
  seedOrder: boolean
}

export type DemoRider = {
  /** App login. */
  username: string
  name: string
  route: { name: string; points: Array<DemoPoint & { label: string }> }
}

export type DemoWarehouse = {
  location: DemoPoint
  rings: Array<{ maxKm: number; feeCents: number }>
  customers: Array<DemoCustomer>
  riders: Array<DemoRider>
}

export const deliveryCutoff = '20:00'

/** Real nearby towns; coordinates are approximate town centers. */
export const demoWarehouses: Record<'Tejupilco' | 'Arcelia', DemoWarehouse> = {
  Tejupilco: {
    location: { latitude: 18.906, longitude: -100.152 },
    rings: [
      { maxKm: 20, feeCents: 3000 },
      { maxKm: 40, feeCents: 5000 },
      { maxKm: 80, feeCents: 8000 },
    ],
    customers: [
      {
        username: 'donpepe',
        name: 'Abarrotes Don Pepe',
        contact: 'José Pérez',
        phone: '724 267 1234',
        address: 'Av. Juárez 120, Centro, Tejupilco de Hidalgo, Méx.',
        delivery: {
          address: 'Av. Juárez 120, Centro, Tejupilco',
          latitude: 18.9062,
          longitude: -100.1521,
        },
        seedOrder: true,
      },
      {
        username: 'esquinita',
        name: 'Tienda La Esquinita',
        contact: 'Marta Ríos',
        phone: '724 267 2345',
        address: 'Calle Morelos 45, Tejupilco de Hidalgo, Méx.',
        delivery: {
          address: 'Calle Morelos 45, Tejupilco',
          latitude: 18.9154,
          longitude: -100.1398,
        },
        seedOrder: true,
      },
      {
        username: 'sanchez',
        name: 'Distribuidora Sánchez',
        contact: 'Ricardo Sánchez',
        phone: '724 269 3456',
        address: 'Carretera Tejupilco–Arcelia km 4, Bodega 3, Tejupilco, Méx.',
        delivery: {
          address: 'Carretera Tejupilco–Arcelia km 4, Bodega 3',
          latitude: 18.871,
          longitude: -100.169,
        },
        seedOrder: false,
      },
      {
        username: 'guero',
        name: 'Minisúper El Güero',
        contact: 'Luis Ortega',
        phone: '724 267 4567',
        address: 'Av. Cristóbal Hidalgo 300, Tejupilco de Hidalgo, Méx.',
        delivery: {
          address: 'Av. Cristóbal Hidalgo 300, Tejupilco',
          latitude: 18.9035,
          longitude: -100.1478,
        },
        seedOrder: false,
      },
      {
        username: 'luvianos',
        name: 'Abarrotes Luvianos',
        contact: 'Teresa Díaz',
        phone: '724 245 1001',
        address: 'Calle Morelos 8, Luvianos, Méx.',
        delivery: {
          address: 'Calle Morelos 8, Luvianos',
          latitude: 18.9172,
          longitude: -100.2815,
        },
        seedOrder: true,
      },
      {
        username: 'temasca',
        name: 'Cremería Temascaltepec',
        contact: 'Rubén Salgado',
        phone: '724 245 1002',
        address: 'Calle Independencia 30, Temascaltepec, Méx.',
        delivery: {
          address: 'Calle Independencia 30, Temascaltepec',
          latitude: 19.0431,
          longitude: -100.0436,
        },
        seedOrder: true,
      },
      {
        username: 'amatepec',
        name: 'Tienda Amatepec',
        contact: 'Lucía Nava',
        phone: '724 245 1003',
        address: 'Calle Reforma 5, Amatepec, Méx.',
        delivery: {
          address: 'Calle Reforma 5, Amatepec',
          latitude: 18.6735,
          longitude: -100.1841,
        },
        seedOrder: true,
      },
      {
        username: 'sansimon',
        name: 'Abarrotes San Simón',
        contact: 'Javier Torres',
        phone: '724 245 1004',
        address: 'Calle Centro 3, San Simón de Guerrero, Méx.',
        delivery: {
          address: 'Calle Centro 3, San Simón de Guerrero',
          latitude: 18.9561,
          longitude: -100.0114,
        },
        seedOrder: true,
      },
    ],
    riders: [
      {
        username: 'rosa',
        name: 'Rosa Demo',
        route: {
          name: 'Ruta Norte y Oriente',
          points: [
            { latitude: 18.9154, longitude: -100.1398, label: 'La Esquinita' },
            { latitude: 18.9561, longitude: -100.0114, label: 'San Simón' },
            { latitude: 19.0431, longitude: -100.0436, label: 'Temascaltepec' },
          ],
        },
      },
      {
        username: 'juan',
        name: 'Juan Demo',
        route: {
          name: 'Ruta Poniente y Sur',
          points: [
            {
              latitude: 18.871,
              longitude: -100.169,
              label: 'Distribuidora Sánchez',
            },
            { latitude: 18.9172, longitude: -100.2815, label: 'Luvianos' },
            { latitude: 18.6735, longitude: -100.1841, label: 'Amatepec' },
          ],
        },
      },
    ],
  },
  Arcelia: {
    location: { latitude: 18.287, longitude: -100.286 },
    rings: [
      { maxKm: 15, feeCents: 3000 },
      { maxKm: 40, feeCents: 5000 },
    ],
    customers: [
      {
        username: 'lospinos',
        name: 'Cremería Los Pinos',
        contact: 'Elena Vargas',
        phone: '724 266 5678',
        address: 'Mercado Municipal local 18, Arcelia, Gro.',
        delivery: {
          address: 'Mercado Municipal local 18, Arcelia',
          latitude: 18.2878,
          longitude: -100.2851,
        },
        seedOrder: true,
      },
      {
        username: 'aldama',
        name: 'Abarrotes Aldama',
        contact: 'Sofía Mena',
        phone: '732 672 0201',
        address: 'Calle Hidalgo 15, Arcelia, Gro.',
        delivery: {
          address: 'Calle Hidalgo 15, Arcelia',
          latitude: 18.2905,
          longitude: -100.284,
        },
        seedOrder: false,
      },
      {
        username: 'sanmiguel',
        name: 'Tienda San Miguel',
        contact: 'Héctor Bahena',
        phone: '732 672 0202',
        address: 'Barrio San Miguel, Arcelia, Gro.',
        delivery: {
          address: 'Barrio San Miguel, Arcelia',
          latitude: 18.284,
          longitude: -100.291,
        },
        seedOrder: false,
      },
    ],
    riders: [
      {
        username: 'pedro',
        name: 'Pedro Demo',
        route: {
          name: 'Ruta Arcelia Centro',
          points: [
            { latitude: 18.2905, longitude: -100.284, label: 'Calle Hidalgo' },
            { latitude: 18.2878, longitude: -100.2851, label: 'Mercado' },
            {
              latitude: 18.284,
              longitude: -100.291,
              label: 'Barrio San Miguel',
            },
          ],
        },
      },
    ],
  },
}

/** Warehouse names of other databases mapped to the profile they use. */
export const warehouseAlias: Record<string, keyof typeof demoWarehouses> = {
  Centro: 'Tejupilco',
}

export function demoProfileFor(warehouseName: string) {
  const key = (
    warehouseName in demoWarehouses
      ? warehouseName
      : warehouseAlias[warehouseName]
  ) as keyof typeof demoWarehouses | undefined
  return key ? demoWarehouses[key] : null
}
