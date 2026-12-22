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
    /** Rider profile of the app (login with a rider account). */
    riderApp: z.boolean(),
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
export const meSchema = z.object({
  customerId: id,
  customerName: z.string(),
  /** Contact data the warehouse keeps for this customer; read-only in the app. */
  contact: z.string().optional(),
  phone: z.string().optional(),
});
export type Me = z.infer<typeof meSchema>;

// GET /warehouses
/** A point on the map. */
export const mapPointSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type MapPoint = z.infer<typeof mapPointSchema>;

export const warehouseSchema = z.object({
  id,
  name: z.string(),
  /** Where it is, to center maps; null when the warehouse has no location yet. */
  point: mapPointSchema.nullish(),
});
export const warehousesSchema = z.array(warehouseSchema);
export type StoreWarehouse = z.infer<typeof warehouseSchema>;

// Branches of the signed-in customer: GET /branches, POST /branches,
// POST /branches/:branchId (full replace), DELETE /branches/:branchId and
// POST /branches/:branchId/photo (multipart, a `photo` file).
export const maxBranches = 20;
export const branchPhotoMaxBytes = 5 * 1024 * 1024;
export const branchFieldsSchema = z.object({
  name: z.string().trim().min(2).max(120),
  address: z.string().trim().min(5).max(300),
  /** Free text, like "Lunes a sábado, 7:00 a 21:00"; empty when unknown. */
  hours: z.string().trim().max(120).default(""),
  /** Null until the customer marks it on the map. */
  point: mapPointSchema.nullable(),
});
export type BranchFields = z.infer<typeof branchFieldsSchema>;
export const branchSchema = z.object({
  id,
  name: z.string(),
  address: z.string(),
  hours: z.string(),
  point: mapPointSchema.nullable(),
  photoUrl: z.string().nullable(),
  /** Closest located warehouse in a straight line; null without a point. */
  nearestWarehouse: z.object({ id, name: z.string(), distanceKm: z.number() }).nullable(),
});
export type Branch = z.infer<typeof branchSchema>;
export const branchesSchema = z.array(branchSchema);
export const branchIdParamsSchema = z.object({ branchId: id });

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
      /** Product photo; null without one or when the server predates the field. */
      imageUrl: z.string().nullable().default(null),
      /** What to add to the cart to order this again; null when the server predates the field. */
      presentationId: id.nullable().default(null),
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

// Rider app (role `rider`, same login as the store): every endpoint needs a
// rider session; customer sessions get 401 there and rider sessions get 401 on
// the customer endpoints. A rider only ever sees their own outing.

// GET /rider/me
export const riderMeSchema = z.object({
  riderId: id,
  riderName: z.string(),
  warehouseId: id,
  warehouseName: z.string(),
});
export type RiderMe = z.infer<typeof riderMeSchema>;

/** GeoJSON LineString, [longitude, latitude] pairs. */
export const riderPathSchema = z.object({
  type: z.literal("LineString"),
  coordinates: z.array(z.array(z.number())),
});
export type RiderPath = z.infer<typeof riderPathSchema>;

const riderWarehousePinSchema = z.object({
  name: z.string(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
});

export const riderRoutePointSchema = z.object({
  id,
  position: z.number().int(),
  latitude: z.number(),
  longitude: z.number(),
  label: z.string(),
  visited: z.boolean(),
  visitedAt: z.string().nullable(),
});
export type RiderRoutePoint = z.infer<typeof riderRoutePointSchema>;

/** Model A (normal route): the open assignment, "En ruta", with its route. */
export const riderRouteOutingSchema = z.object({
  assignmentId: id,
  startedAt: z.string(),
  /** Null when the assignment has no route attached. */
  route: z
    .object({
      id,
      name: z.string(),
      color: z.string(),
      path: riderPathSchema.nullable(),
      distanceKm: z.number().nullable(),
      durationMin: z.number().nullable(),
      points: z.array(riderRoutePointSchema),
    })
    .nullable(),
  warehouse: riderWarehousePinSchema,
});
export type RiderRouteOuting = z.infer<typeof riderRouteOutingSchema>;

export const riderStopStatusSchema = z.enum([
  "Pendiente",
  "Entregado",
  "No entregado",
]);
export type RiderStopStatus = z.infer<typeof riderStopStatusSchema>;

export const riderStopLineSchema = z.object({
  productName: z.string(),
  presentationName: z.string(),
  quantity: z.number().int(),
});
export type RiderStopLine = z.infer<typeof riderStopLineSchema>;

export const riderStopSchema = z.object({
  id,
  /** 0-based visiting order in the run. */
  position: z.number().int(),
  status: riderStopStatusSchema,
  orderId: id,
  customerName: z.string(),
  address: z.string(),
  references: z.string(),
  phone: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  totalCents: z.number().int(),
  /** What the customer said they will pay with, if given. */
  cashTenderedCents: z.number().int().nullable(),
  /** What the rider declared, once marked delivered. */
  cashReportedCents: z.number().int().nullable(),
  reason: z.string().nullable(),
  markedAt: z.string().nullable(),
  /** Products to hand over; empty when the server predates the field. */
  lines: z.array(riderStopLineSchema).default([]),
});
export type RiderStop = z.infer<typeof riderStopSchema>;

/** Model B (delivery orders): a confirmed run with its stops in order. */
export const riderRunOutingSchema = z.object({
  runId: id,
  /** Delivery day (YYYY-MM-DD, warehouse time). */
  date: z.string(),
  color: z.string(),
  path: riderPathSchema.nullable(),
  distanceKm: z.number().nullable(),
  durationMin: z.number().nullable(),
  stops: z.array(riderStopSchema),
  warehouse: riderWarehousePinSchema,
});
export type RiderRunOuting = z.infer<typeof riderRunOutingSchema>;

// GET /rider/today
export const riderTodaySchema = z.object({
  /** Today in warehouse time (YYYY-MM-DD). */
  date: z.string(),
  serverTime: z.string(),
  /** Model A outing, or null. */
  route: riderRouteOutingSchema.nullable(),
  /** Model B runs of today plus older runs that still have pending stops. */
  runs: z.array(riderRunOutingSchema),
  /** Locations are accepted only while this is true. */
  active: z.boolean(),
});
export type RiderToday = z.infer<typeof riderTodaySchema>;

const markIdSchema = z.string().trim().min(1).max(100);
/** ISO timestamp of an offline mark; the server caps it at its own time. */
const clientTimeSchema = z.string().datetime({ offset: true });

export const riderFailReasonSchema = z.enum([
  "No estaba",
  "No quiso",
  "Dirección no encontrada",
  "Otro",
]);
export type RiderFailReason = z.infer<typeof riderFailReasonSchema>;

// POST /rider/stops/:stopId/mark  (idempotent by markId; rider marks never post cash)
export const riderStopParamsSchema = z.object({ stopId: id });
export const riderMarkStopRequestSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("Entregado"),
    markId: markIdSchema,
    /** Cash the rider collected; defaults to the order total. */
    cashReportedCents: z.number().int().min(0).max(100_000_000).nullish(),
    markedAt: clientTimeSchema.nullish(),
  }),
  z.object({
    status: z.literal("No entregado"),
    markId: markIdSchema,
    reason: riderFailReasonSchema,
    /** Kept only with the reason "Otro". */
    note: z.string().trim().max(200).nullish(),
    markedAt: clientTimeSchema.nullish(),
  }),
]);
export type RiderMarkStopRequest = z.infer<typeof riderMarkStopRequestSchema>;
export const riderMarkStopResultSchema = z.object({
  stopId: id,
  status: riderStopStatusSchema,
  /** Always false for rider marks: cash and stock post at the settlement. */
  settled: z.boolean(),
  /** The same markId had been applied before; nothing changed. */
  replayed: z.boolean(),
});
export type RiderMarkStopResult = z.infer<typeof riderMarkStopResultSchema>;

// POST /rider/points/:pointId/visit  (model A; idempotent by markId)
export const riderPointParamsSchema = z.object({ pointId: id });
export const riderVisitPointRequestSchema = z.object({
  markId: markIdSchema,
  visitedAt: clientTimeSchema.nullish(),
});
export type RiderVisitPointRequest = z.infer<typeof riderVisitPointRequestSchema>;
export const riderVisitPointResultSchema = z.object({
  pointId: id,
  visitedAt: z.string(),
  replayed: z.boolean(),
});
export type RiderVisitPointResult = z.infer<typeof riderVisitPointResultSchema>;

// POST /rider/location  (batch of up to 100 fixes, only during an active outing)
export const riderLocationBatchMax = 100;
export const riderLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(100_000).nullish(),
  recordedAt: clientTimeSchema,
});
export const riderLocationBatchSchema = z.object({
  locations: z.array(riderLocationSchema).min(1).max(riderLocationBatchMax),
});
export type RiderLocationBatch = z.infer<typeof riderLocationBatchSchema>;
export const riderLocationResultSchema = z.object({
  accepted: z.number().int(),
});

// Rider sales on the way (model A). A sale is a declaration linked to the
// rider's open assignment: it never posts cash or moves stock (that happens at
// the settlement). Lines come from the load; quantities are in the sold
// presentation and can never exceed what is left on the truck.

export const riderLoadPresentationSchema = z.object({
  id,
  name: z.string(),
  factor: z.number().int(),
  /** Route list price of one presentation, before customer rules. */
  priceCents: z.number().int(),
});
export type RiderLoadPresentation = z.infer<typeof riderLoadPresentationSchema>;
export const riderLoadItemSchema = z.object({
  productId: id,
  name: z.string(),
  imageUrl: z.string().nullable(),
  /** Base units handed to the rider. */
  assignedQuantity: z.number().int(),
  /** Base units still on the truck (assigned − declared sales). */
  remainingQuantity: z.number().int(),
  presentations: z.array(riderLoadPresentationSchema),
});
export type RiderLoadItem = z.infer<typeof riderLoadItemSchema>;
// GET /rider/load  (404-free: `assignmentId` null when there is no open load)
export const riderLoadSchema = z.object({
  assignmentId: id.nullable(),
  items: z.array(riderLoadItemSchema),
});
export type RiderLoad = z.infer<typeof riderLoadSchema>;

// GET /rider/customers?q=
export const riderCustomerRuleSchema = z.object({
  presentationId: id,
  minQuantity: z.number().int(),
  /** Exactly one of the two is set. */
  discountBps: z.number().int().nullable(),
  priceCents: z.number().int().nullable(),
});
export type RiderCustomerRule = z.infer<typeof riderCustomerRuleSchema>;
export const riderCustomerSchema = z.object({
  id,
  name: z.string(),
  phone: z.string(),
  /** Commercial rules, so the phone can show the price offline; the server freezes the final one. */
  rules: z.array(riderCustomerRuleSchema),
});
export type RiderCustomer = z.infer<typeof riderCustomerSchema>;
export const riderCustomersSchema = z.array(riderCustomerSchema);

export const riderSaleLineRequestSchema = z.object({
  presentationId: id,
  /** Quantity in that presentation, at least 1. */
  quantity: z.number().int().min(1).max(100_000),
});
// POST /rider/sales  (idempotent by saleId; offline `soldAt` capped at server time)
export const riderCreateSaleRequestSchema = z.object({
  saleId: markIdSchema,
  /** Customer of the warehouse; null or absent = «Público general». */
  customerId: id.nullish(),
  lines: z.array(riderSaleLineRequestSchema).min(1).max(100),
  /** Cash the customer handed over; at least the total. */
  cashReceivedCents: z.number().int().min(0).max(2_000_000_000),
  soldAt: clientTimeSchema.nullish(),
});
export type RiderCreateSaleRequest = z.infer<typeof riderCreateSaleRequestSchema>;
export const riderSaleLineSchema = z.object({
  productId: id,
  productName: z.string(),
  presentationId: id,
  presentationName: z.string(),
  quantity: z.number().int(),
  /** Base units (quantity × presentation factor). */
  baseQuantity: z.number().int(),
  listPriceCents: z.number().int(),
  /** Frozen unit price after the customer's rules. */
  unitPriceCents: z.number().int(),
  lineCents: z.number().int(),
});
export type RiderSaleLine = z.infer<typeof riderSaleLineSchema>;
export const riderSaleSchema = z.object({
  id,
  saleId: z.string(),
  customerId: id.nullable(),
  customerName: z.string(),
  soldAt: z.string(),
  totalCents: z.number().int(),
  cashReceivedCents: z.number().int(),
  changeCents: z.number().int(),
  lines: z.array(riderSaleLineSchema),
  /** The same saleId had been recorded before; nothing changed. */
  replayed: z.boolean().optional(),
});
export type RiderSale = z.infer<typeof riderSaleSchema>;
// GET /rider/sales  (today's sales of the rider, newest first)
export const riderSalesSchema = z.object({
  totalCents: z.number().int(),
  sales: z.array(riderSaleSchema),
});
export type RiderSales = z.infer<typeof riderSalesSchema>;

/**
 * Icons a product category can use. The key is what the database stores; each app maps
 * it to its own icon set. Add keys freely, but never rename one that is already in use.
 */
export const categoryIcons = [
  'groceries', 'dairy', 'milk', 'yogurt', 'cheese', 'eggs', 'beverages', 'water', 'juice', 'coffee', 'beer', 'snacks', 'sweets',
  'bakery', 'meat', 'frozen', 'produce', 'canned', 'cleaning', 'hygiene', 'baby', 'pets', 'other',
  'uhtMilk', 'flavoredMilk', 'cream', 'powderedMilk', 'drinkableYogurt', 'freshCheese', 'butter', 'iceCream', 'dessert',
] as const
export type CategoryIcon = (typeof categoryIcons)[number]

/**
 * `GET categories`: categories managed in abasto-web, in display order. `icon` stays a plain
 * string so an installed app survives keys added later (it falls back to a generic icon).
 */
export const categorySchema = z.object({ name: z.string(), icon: z.string() })
export type StoreCategory = z.infer<typeof categorySchema>
export const categoriesSchema = z.array(categorySchema)

/** `GET featured?warehouseId=`: product ids, best sellers first. Products without sales are not listed. */
export const featuredSchema = z.array(z.string())
