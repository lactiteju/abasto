ALTER TABLE "order_settings" ADD COLUMN "delivery_cutoff" time(0) DEFAULT '20:00' NOT NULL;--> statement-breakpoint
ALTER TABLE "order_deliveries" ADD COLUMN "delivery_date" date;--> statement-breakpoint
-- Backfill: existing rows were delivered the day after they were placed, in warehouse local time.
UPDATE "order_deliveries" SET "delivery_date" = (("created_at" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Mexico_City')::date + 1 WHERE "delivery_date" IS NULL;--> statement-breakpoint
ALTER TABLE "order_deliveries" ALTER COLUMN "delivery_date" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "order_deliveries_warehouse_date_idx" ON "order_deliveries" USING btree ("warehouse_id","delivery_date");
