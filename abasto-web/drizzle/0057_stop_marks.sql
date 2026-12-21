DROP INDEX "delivery_plan_stops_order_unique";--> statement-breakpoint
ALTER TABLE "delivery_plan_stops" ADD COLUMN "mark_id" text;--> statement-breakpoint
ALTER TABLE "delivery_plan_stops" ADD COLUMN "resolution" text;--> statement-breakpoint
ALTER TABLE "delivery_plan_stops" ADD COLUMN "settled_at" timestamp;--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_plan_stops_order_unique" ON "delivery_plan_stops" USING btree ("order_id") WHERE "delivery_plan_stops"."status" <> 'No entregado';--> statement-breakpoint
ALTER TABLE "delivery_plan_stops" ADD CONSTRAINT "delivery_plan_stops_resolution_check" CHECK ("delivery_plan_stops"."resolution" is null or "delivery_plan_stops"."resolution" in ('Reprogramado', 'Cancelado'));