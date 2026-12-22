/**
 * Data of the live demo (development only): shop branches, the third rider of
 * Tejupilco, registration requests, incidents and the demo photos.
 *
 * Photos are public https URLs (object storage is not needed to read them);
 * each one was checked to answer 200 with an image content type.
 */

const commons = 'https://thumb.wikimedia.org/wikipedia/commons/thumb'

export const storefrontPhotos = [
  // Wikimedia Commons «Tienda de Abarrotes Los Altos.jpg», CC BY-SA 4.0
  // https://commons.wikimedia.org/wiki/File:Tienda_de_Abarrotes_Los_Altos.jpg
  `${commons}/0/06/Tienda_de_Abarrotes_Los_Altos.jpg/960px-Tienda_de_Abarrotes_Los_Altos.jpg`,
  // «Tienda de Abarrotes Vinos y Licores de Santa Anita.jpg», CC BY-SA 4.0
  // https://commons.wikimedia.org/wiki/File:Tienda_de_Abarrotes_Vinos_y_Licores_de_Santa_Anita.jpg
  `${commons}/1/1a/Tienda_de_Abarrotes_Vinos_y_Licores_de_Santa_Anita.jpg/960px-Tienda_de_Abarrotes_Vinos_y_Licores_de_Santa_Anita.jpg`,
  // «Tienda de abarrotes, Mercado Michoacán.jpg», CC BY-SA 4.0
  // https://commons.wikimedia.org/wiki/File:Tienda_de_abarrotes,_Mercado_Michoac%C3%A1n.jpg
  `${commons}/e/e1/Tienda_de_abarrotes%2C_Mercado_Michoac%C3%A1n.jpg/960px-Tienda_de_abarrotes%2C_Mercado_Michoac%C3%A1n.jpg`,
] as const

/** Flickr «Spilled Milk», CC BY 2.0: https://www.flickr.com/photo.gne?id=1233730764 */
export const damagedMilkPhoto =
  'https://live.staticflickr.com/1376/1233730764_8b9d26a4a5_b.jpg'

export type DemoBranch = {
  name: string
  address: string
  hours: string
  point: { lat: number; lng: number } | null
  /** Index in `storefrontPhotos`; null leaves the branch without a photo. */
  photo: number | null
}

/** By customer name; the first one edits the branch the customer already has. */
export const demoBranches: Record<string, Array<DemoBranch>> = {
  'Abarrotes Don Pepe': [
    {
      name: 'Matriz Centro',
      address: 'Av. Juárez 120, Centro, Tejupilco de Hidalgo, Méx.',
      hours: 'Lun a sáb 7:00 a 21:00',
      point: { lat: 18.9062, lng: -100.1521 },
      photo: 0,
    },
    {
      name: 'Sucursal Mercado',
      address: 'Mercado Municipal local 4, Tejupilco de Hidalgo, Méx.',
      hours: 'Todos los días 8:00 a 18:00',
      point: { lat: 18.9048, lng: -100.1505 },
      photo: 1,
    },
    {
      name: 'Bodega',
      address: 'Calle Allende 14, Tejupilco de Hidalgo, Méx.',
      hours: '',
      point: null,
      photo: null,
    },
  ],
  'Abarrotes Luvianos': [
    {
      name: 'Matriz Luvianos',
      address: 'Calle Morelos 8, Luvianos, Méx.',
      hours: 'Lun a dom 7:00 a 20:00',
      point: { lat: 18.9172, lng: -100.2815 },
      photo: 2,
    },
    {
      name: 'Sucursal Plaza',
      address: 'Plaza Principal 3, Luvianos, Méx.',
      hours: 'Lun a sáb 9:00 a 19:00',
      point: { lat: 18.9181, lng: -100.2831 },
      photo: 0,
    },
  ],
  'Cremería Los Pinos': [
    {
      name: 'Local del mercado',
      address: 'Mercado Municipal local 18, Arcelia, Gro.',
      hours: 'Lun a sáb 6:00 a 17:00',
      point: { lat: 18.2878, lng: -100.2851 },
      photo: 2,
    },
    {
      name: 'Sucursal Centro',
      address: 'Calle 5 de Mayo 22, Centro, Arcelia, Gro.',
      hours: 'Lun a dom 8:00 a 20:00',
      point: { lat: 18.2891, lng: -100.2843 },
      photo: 1,
    },
  ],
}

/** Ten-digit phones of the delivery demo riders. */
export const riderPhones: Record<string, string> = {
  'Rosa Demo': '7241110001',
  'Juan Demo': '7241110002',
  'Pedro Demo': '7321110003',
}

export const roadRider = {
  warehouse: 'Tejupilco',
  username: 'carlos',
  name: 'Carlos Demo',
  phone: '7241110004',
  route: {
    name: 'Ruta de venta Tejupilco Centro',
    points: [
      { latitude: 18.9062, longitude: -100.1521, label: 'Don Pepe' },
      { latitude: 18.9035, longitude: -100.1478, label: 'El Güero' },
      { latitude: 18.9154, longitude: -100.1398, label: 'La Esquinita' },
    ],
  },
}

export type DemoRegistration = {
  warehouse: 'Tejupilco' | 'Arcelia'
  businessName: string
  contactName: string
  phone: string
  email: string
  address: string
  photo: number
  outcome:
    | { status: 'pending' }
    | { status: 'approved'; username: string }
    | { status: 'rejected'; reason: string }
}

export const demoRegistrations: Array<DemoRegistration> = [
  {
    warehouse: 'Tejupilco',
    businessName: 'Miscelánea La Bendición',
    contactName: 'Carmen Ruiz',
    phone: '7242220001',
    email: 'bendicion@example.com',
    address: 'Calle Hidalgo 34, Centro, Tejupilco de Hidalgo, Méx.',
    photo: 0,
    outcome: { status: 'pending' },
  },
  {
    warehouse: 'Tejupilco',
    businessName: 'Abarrotes El Roble',
    contactName: 'Mario Gómez',
    phone: '7242220002',
    email: 'elroble@example.com',
    address: 'Av. Lázaro Cárdenas 51, Tejupilco de Hidalgo, Méx.',
    photo: 1,
    outcome: { status: 'pending' },
  },
  {
    warehouse: 'Tejupilco',
    businessName: 'Tienda Doña Lupita',
    contactName: 'Guadalupe Pérez',
    phone: '7242220003',
    email: 'lupita@example.com',
    address: 'Calle Allende 7, Tejupilco de Hidalgo, Méx.',
    photo: 2,
    outcome: { status: 'approved', username: 'lupita' },
  },
  {
    warehouse: 'Tejupilco',
    businessName: 'Puesto Sin Local',
    contactName: 'Raúl Díaz',
    phone: '7242220004',
    email: 'puesto@example.com',
    address: 'Carretera a Luvianos km 2, Tejupilco, Méx.',
    photo: 0,
    outcome: {
      status: 'rejected',
      reason: 'La foto no muestra la fachada de un negocio.',
    },
  },
  {
    warehouse: 'Arcelia',
    businessName: 'Minisúper La Central',
    contactName: 'Norma Salas',
    phone: '7322220005',
    email: 'lacentral@example.com',
    address: 'Calle Guerrero 12, Centro, Arcelia, Gro.',
    photo: 1,
    outcome: { status: 'pending' },
  },
]

export const demoIncidents: Array<{
  warehouse: 'Tejupilco' | 'Arcelia'
  customer: string
  type: 'Dañado' | 'Faltante' | 'Producto equivocado'
  description: string
  /** Set to resolve it right away. */
  resolution?: { resolution: 'Reposición' | 'Solo registro'; note: string }
}> = [
  {
    warehouse: 'Tejupilco',
    customer: 'Abarrotes Don Pepe',
    type: 'Dañado',
    description: 'Un envase llegó roto y se derramó la leche.',
  },
  {
    warehouse: 'Tejupilco',
    customer: 'Tienda La Esquinita',
    type: 'Faltante',
    description: 'Faltó una caja al recibir el pedido.',
  },
  {
    warehouse: 'Tejupilco',
    customer: 'Abarrotes Luvianos',
    type: 'Producto equivocado',
    description: 'Llegó otro sabor.',
    resolution: {
      resolution: 'Reposición',
      note: 'Se entrega el producto correcto en el mostrador.',
    },
  },
  {
    warehouse: 'Arcelia',
    customer: 'Cremería Los Pinos',
    type: 'Dañado',
    description: 'Cajas golpeadas y con fuga.',
  },
]
