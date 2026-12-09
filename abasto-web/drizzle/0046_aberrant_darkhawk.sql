ALTER TABLE "customers" ADD COLUMN "warehouse_id" uuid;--> statement-breakpoint
UPDATE "customers" SET "warehouse_id" = COALESCE(
  (SELECT "id" FROM "warehouses" WHERE lower("name") = 'tejupilco' ORDER BY "created_at" LIMIT 1),
  (SELECT "id" FROM "warehouses" WHERE "is_default" LIMIT 1)
) WHERE "warehouse_id" IS NULL;--> statement-breakpoint
ALTER TABLE "customers" ALTER COLUMN "warehouse_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "customers_warehouse_idx" ON "customers" USING btree ("warehouse_id");
