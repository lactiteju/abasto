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
export const placeOrderRequestSchema = cartRequestSchema.extend({
  notes: z.string().max(500).optional(),
});
export type PlaceOrderRequest = z.infer<typeof placeOrderRequestSchema>;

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
  totalCents: z.number(),
  notes: z.string(),
  createdAt: z.string(),
  expiresAt: z.string(),
  lines: z.array(
    z.object({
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
