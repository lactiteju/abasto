/**
 * Contracts of the mobile API (`/api/mobile/v1/*`) shared by abasto-web and
 * abasto-mobile: zod schemas plus the types inferred from them. Money is
 * integer cents; dates travel as ISO-8601 strings.
 */
import { z } from "zod";

const id = z.string().min(1);

export const errorCodes = [
  "unauthorized",
  "forbidden",
  "not_found",
  "conflict",
  "invalid",
  "rate_limited",
  "unexpected",
] as const;
export const apiErrorSchema = z.object({
  error: z.object({ code: z.enum(errorCodes), message: z.string() }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

// GET /config (public)
export const appConfigSchema = z.object({
  minAppVersion: z.string(),
  features: z.object({
    delivery: z.boolean(),
    selfRegistration: z.boolean(),
    incidents: z.boolean(),
  }),
});
export type AppConfig = z.infer<typeof appConfigSchema>;

/** Phone/WhatsApp: 10 to 15 digits once spaces, dashes and a leading + are removed. */
export const phoneSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s().-]/g, "").replace(/^\+/, ""))
  .pipe(z.string().regex(/^\d{10,15}$/));

// GET /me
export const meSchema = z.object({ customerId: id, customerName: z.string() });
export type Me = z.infer<typeof meSchema>;

// GET /warehouses
export const warehouseSchema = z.object({ id, name: z.string() });
export const warehousesSchema = z.array(warehouseSchema);
export type StoreWarehouse = z.infer<typeof warehouseSchema>;

// GET /catalog?warehouseId= and GET /buy-again?warehouseId=
export const warehouseQuerySchema = z.object({ warehouseId: id });
export type WarehouseQuery = z.infer<typeof warehouseQuerySchema>;

export const availabilitySchema = z.enum(["Disponible", "Pocas", "Agotado"]);
export type Availability = z.infer<typeof availabilitySchema>;
export const presentationSchema = z.object({
  id,
  name: z.string(),
  factor: z.number(),
  isDefault: z.boolean(),
  priceCents: z.number(),
  availability: availabilitySchema,
});
export type StorePresentation = z.infer<typeof presentationSchema>;
export const productSchema = z.object({
  id,
  name: z.string(),
  brand: z.string(),
  description: z.string(),
  category: z.string(),
  imageUrl: z.string().nullable(),
  presentations: z.array(presentationSchema),
});
export const catalogSchema = z.array(productSchema);
export type StoreProduct = z.infer<typeof productSchema>;

// POST /cart/preview and POST /orders
export const cartLineSchema = z.object({
  presentationId: id,
  quantity: z.number(),
});
export const cartRequestSchema = z.object({
  warehouseId: id,
  lines: z.array(cartLineSchema).max(200),
});
export type CartRequest = z.infer<typeof cartRequestSchema>;

// Home delivery (dormant behind `features.delivery`): POST /delivery/quote and
// the `delivery` block of POST /orders.
export const fulfillmentSchema = z.enum(["pickup", "delivery"]);
export type Fulfillment = z.infer<typeof fulfillmentSchema>;
export const latitudeSchema = z.number().min(-90).max(90);
export const longitudeSchema = z.number().min(-180).max(180);

/** Calendar day, YYYY-MM-DD. */
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const deliveryQuoteRequestSchema = z.object({
  warehouseId: id,
  lat: latitudeSchema,
  lng: longitudeSchema,
});
export type DeliveryQuoteRequest = z.infer<typeof deliveryQuoteRequestSchema>;
export const deliveryQuoteSchema = z.object({
  /** Straight-line km from the warehouse. */
  distanceKm: z.number(),
  inRange: z.boolean(),
  /** Fixed fee of the ring that reaches the customer; null when out of range. */
  feeCents: z.number().nullable(),
  /** How far the last ring reaches. */
  maxKm: z.number(),
  /** Day the order would arrive if placed now (YYYY-MM-DD, warehouse local time); the server decides it. */
  deliveryDate: isoDate,
  /** Order cutoff, "HH:MM" warehouse local time: before it the order arrives tomorrow. */
  cutoff: z.string().regex(/^\d{2}:\d{2}$/),
});
export type DeliveryQuote = z.infer<typeof deliveryQuoteSchema>;

export const deliveryRequestSchema = z.object({
  address: z.string().trim().min(5).max(300),
  references: z.string().trim().max(300).default(""),
  phone: phoneSchema,
  lat: latitudeSchema,
  lng: longitudeSchema,
  /** "¿Con cuánto pagarás?": cash for the rider, at least the order total. */
  cashTenderedCents: z.number().int().positive().max(100_000_000).optional(),
});
export type DeliveryRequest = z.infer<typeof deliveryRequestSchema>;

export const placeOrderRequestSchema = cartRequestSchema
  .extend({
    notes: z.string().max(500).optional(),
    fulfillment: fulfillmentSchema.default("pickup"),
    delivery: deliveryRequestSchema.optional(),
  })
  .refine((value) => value.fulfillment !== "delivery" || value.delivery, {
    path: ["delivery"],
  });
export type PlaceOrderRequest = z.input<typeof placeOrderRequestSchema>;

export const cartPreviewSchema = z.object({
  totalCents: z.number(),
  lines: z.array(
    z.object({
      presentationId: id,
      quantity: z.number(),
      listPriceCents: z.number().nullable(),
      unitPriceCents: z.number().nullable(),
      lineTotalCents: z.number().nullable(),
      rule: z
        .object({
          minQuantity: z.number(),
          discountBps: z.number().nullable(),
          priceCents: z.number().nullable(),
        })
        .nullable(),
    }),
  ),
});
export type CartPreview = z.infer<typeof cartPreviewSchema>;

// POST /orders, GET /orders, POST /orders/:id/cancel
export const orderStatusSchema = z.enum([
  "Reservado",
  "Recogido",
  "Cancelado",
  "Vencido",
]);
export type OrderStatus = z.infer<typeof orderStatusSchema>;
export const orderSchema = z.object({
  id,
  warehouseId: id,
  warehouseName: z.string(),
  status: orderStatusSchema,
  /** `delivery` orders stay Reservado until delivered and never expire. */
  fulfillment: fulfillmentSchema,
  /** Delivery block (status, rider, fee…); null for pickup orders. */
  delivery: z
    .object({
      status: z.enum(["Pendiente", "En camino", "Entregado"]),
      address: z.string(),
      references: z.string(),
      phone: z.string(),
      /** Already included in `totalCents`. */
      feeCents: z.number(),
      distanceKm: z.number(),
      cashTenderedCents: z.number().nullable(),
      /** Day the order is delivered (YYYY-MM-DD), decided by the server when ordering. */
      deliveryDate: isoDate,
      /** The customer can cancel until this instant (ISO). */
      cancelableUntil: z.string(),
      riderName: z.string().nullable(),
      assignedAt: z.string().nullable(),
      onTheWayAt: z.string().nullable(),
      deliveredAt: z.string().nullable(),
    })
    .nullable(),
  totalCents: z.number(),
  notes: z.string(),
  createdAt: z.string(),
  expiresAt: z.string(),
  /** When a Recogido order was picked up (the incident window starts then); null otherwise. */
  pickedUpAt: z.string().nullable(),
  lines: z.array(
    z.object({
      /** Order line id: what an incident refers to. */
      id,
      productName: z.string(),
      presentationName: z.string(),
      quantity: z.number(),
      unitPriceCents: z.number(),
      lineTotalCents: z.number(),
    }),
  ),
});
export const ordersSchema = z.array(orderSchema);
export type StoreOrder = z.infer<typeof orderSchema>;
export const orderIdParamsSchema = z.object({ orderId: id });

// Registration requests (public): GET /registrations/warehouses,
// POST /registrations (multipart: the fields below plus a `photo` file),
// GET /registrations/:registrationId
export const registrationStatusSchema = z.enum([
  "Pendiente",
  "Aprobada",
  "Rechazada",
]);
export type RegistrationStatus = z.infer<typeof registrationStatusSchema>;

export const registrationFieldsSchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  contactName: z.string().trim().min(2).max(120),
  phone: phoneSchema,
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(160)
    .pipe(z.email()),
  address: z.string().trim().min(5).max(300),
  warehouseId: id,
  /** Expo push token of this device, so the outcome can be pushed. Optional. */
  pushToken: z.string().trim().max(200).optional(),
  pushPlatform: z.enum(["ios", "android"]).optional(),
});
export type RegistrationFields = z.infer<typeof registrationFieldsSchema>;

export const registrationSchema = z.object({
  id,
  status: registrationStatusSchema,
  businessName: z.string(),
  warehouseName: z.string(),
  /** Why it was rejected; null otherwise. */
  reason: z.string().nullable(),
  createdAt: z.string(),
  reviewedAt: z.string().nullable(),
});
export type Registration = z.infer<typeof registrationSchema>;
export const registrationIdParamsSchema = z.object({ registrationId: id });
export const registrationPhotoMaxBytes = 5 * 1024 * 1024;

// Incidents (customer): POST /orders/:orderId/incidents (multipart: the fields
// below plus a `photo` file), GET /incidents (mine, newest first).
export const incidentTypeSchema = z.enum(["Dañado", "Faltante", "Producto equivocado"]);
export type IncidentType = z.infer<typeof incidentTypeSchema>;
export const incidentStatusSchema = z.enum(["Abierta", "Resuelta"]);
export type IncidentStatus = z.infer<typeof incidentStatusSchema>;
export const incidentResolutionSchema = z.enum(["Reposición", "Solo registro"]);
export type IncidentResolution = z.infer<typeof incidentResolutionSchema>;

export const incidentFieldsSchema = z.object({
  lineId: id,
  type: incidentTypeSchema,
  /** Units of the order line's presentation, 1 up to the line quantity. */
  quantity: z.coerce.number().int().min(1).max(100000),
  description: z.string().trim().max(300),
});
export type IncidentFields = z.infer<typeof incidentFieldsSchema>;

export const incidentSchema = z.object({
  id,
  orderId: id,
  lineId: id,
  productName: z.string(),
  presentationName: z.string(),
  type: incidentTypeSchema,
  quantity: z.number(),
  description: z.string(),
  status: incidentStatusSchema,
  resolution: incidentResolutionSchema.nullable(),
  /** The warehouse's note when resolved. */
  note: z.string().nullable(),
  createdAt: z.string(),
  resolvedAt: z.string().nullable(),
});
export type Incident = z.infer<typeof incidentSchema>;
export const incidentsSchema = z.array(incidentSchema);
export const incidentPhotoMaxBytes = 5 * 1024 * 1024;

// Push devices (signed-in customer): POST /devices attaches this device's Expo
// push token to the customer, DELETE /devices/:token detaches it on sign out.
// Notifications carry `data: { orderId }` or `data: { registrationId }`.
export const expoPushTokenSchema = z
  .string()
  .trim()
  .regex(/^Expo(nent)?PushToken\[[^\]\s]+\]$/, "Token de notificaciones inválido.");
export const devicePlatformSchema = z.enum(["ios", "android"]);
export const registerDeviceRequestSchema = z.object({
  token: expoPushTokenSchema,
  platform: devicePlatformSchema,
});
export type RegisterDeviceRequest = z.infer<typeof registerDeviceRequestSchema>;
export const deviceTokenParamsSchema = z.object({ token: expoPushTokenSchema });
export const okSchema = z.object({ ok: z.literal(true) });
