CREATE TABLE "product_costs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"list_price_per_piece" integer DEFAULT 0 NOT NULL,
	"fixed_discount_per_piece" integer DEFAULT 0 NOT NULL,
	"promotion_per_piece" integer DEFAULT 0 NOT NULL,
	"effective_from" timestamp DEFAULT clock_timestamp() NOT NULL,
	"created_by" text NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"source" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "product_costs_amounts_min" CHECK ("product_costs"."list_price_per_piece" >= 0 and "product_costs"."fixed_discount_per_piece" >= 0 and "product_costs"."promotion_per_piece" >= 0),
	CONSTRAINT "product_costs_source_check" CHECK ("product_costs"."source" in ('manual', 'bulk', 'reception', 'migration'))
);
--> statement-breakpoint
ALTER TABLE "product_costs" ADD CONSTRAINT "product_costs_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_costs" ADD CONSTRAINT "product_costs_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_costs" ADD CONSTRAINT "product_costs_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "product_costs_current_idx" ON "product_costs" USING btree ("warehouse_id","product_id","effective_from");--> statement-breakpoint
INSERT INTO "product_costs" ("warehouse_id", "product_id", "list_price_per_piece", "fixed_discount_per_piece", "promotion_per_piece", "created_by", "reason", "source")
SELECT w."id", p."id", p."list_price_per_piece", p."fixed_discount_per_piece", p."promotion_per_piece",
	(SELECT u."id" FROM "user" u ORDER BY (u."role" = 'owner') DESC, u."created_at" ASC LIMIT 1),
	'Costo global previo', 'migration'
FROM "warehouses" w CROSS JOIN "products" p
WHERE EXISTS (SELECT 1 FROM "user");
--> statement-breakpoint
CREATE FUNCTION product_costs_append_only() RETURNS trigger AS $$
BEGIN
	RAISE EXCEPTION 'product_costs is append-only' USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER product_costs_no_update_delete
BEFORE UPDATE OR DELETE ON product_costs
FOR EACH ROW EXECUTE FUNCTION product_costs_append_only();
--> statement-breakpoint
CREATE TRIGGER product_costs_no_truncate
BEFORE TRUNCATE ON product_costs
FOR EACH STATEMENT EXECUTE FUNCTION append_only_no_truncate();
