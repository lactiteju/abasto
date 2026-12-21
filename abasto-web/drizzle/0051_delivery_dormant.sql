CREATE TABLE "delivery_zones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"max_km" double precision NOT NULL,
	"fee_cents" integer NOT NULL,
	CONSTRAINT "delivery_zones_max_km_min" CHECK ("delivery_zones"."max_km" > 0),
	CONSTRAINT "delivery_zones_fee_min" CHECK ("delivery_zones"."fee_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "order_deliveries" (
	"order_id" uuid PRIMARY KEY NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"address" text NOT NULL,
	"references" text DEFAULT '' NOT NULL,
	"phone" text NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"distance_km" double precision NOT NULL,
	"fee_cents" integer NOT NULL,
	"cash_tendered_cents" integer,
	"rider_id" uuid,
	"status" text DEFAULT 'Pendiente' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"assigned_at" timestamp,
	"on_the_way_at" timestamp,
	"delivered_at" timestamp,
	CONSTRAINT "order_deliveries_status_check" CHECK ("order_deliveries"."status" in ('Pendiente', 'En camino', 'Entregado', 'Cancelado')),
	CONSTRAINT "order_deliveries_fee_min" CHECK ("order_deliveries"."fee_cents" >= 0),
	CONSTRAINT "order_deliveries_tendered_min" CHECK ("order_deliveries"."cash_tendered_cents" is null or "order_deliveries"."cash_tendered_cents" > 0)
);
--> statement-breakpoint
ALTER TABLE "warehouses" ADD COLUMN "latitude" double precision;--> statement-breakpoint
ALTER TABLE "warehouses" ADD COLUMN "longitude" double precision;--> statement-breakpoint
ALTER TABLE "order_settings" ADD COLUMN "delivery_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "fulfillment" text DEFAULT 'pickup' NOT NULL;--> statement-breakpoint
ALTER TABLE "delivery_zones" ADD CONSTRAINT "delivery_zones_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_deliveries" ADD CONSTRAINT "order_deliveries_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_deliveries" ADD CONSTRAINT "order_deliveries_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_deliveries" ADD CONSTRAINT "order_deliveries_rider_id_riders_id_fk" FOREIGN KEY ("rider_id") REFERENCES "public"."riders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_zones_warehouse_km_unique" ON "delivery_zones" USING btree ("warehouse_id","max_km");--> statement-breakpoint
CREATE INDEX "order_deliveries_warehouse_status_idx" ON "order_deliveries" USING btree ("warehouse_id","status");--> statement-breakpoint
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_coordinates_check" CHECK (("warehouses"."latitude" is null and "warehouses"."longitude" is null) or ("warehouses"."latitude" between -90 and 90 and "warehouses"."longitude" between -180 and 180));--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_fulfillment_check" CHECK ("orders"."fulfillment" in ('pickup', 'delivery')) NOT VALID;--> statement-breakpoint
ALTER TABLE "orders" VALIDATE CONSTRAINT "orders_fulfillment_check";