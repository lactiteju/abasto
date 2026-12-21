CREATE TABLE "rider_sale_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sale_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"presentation_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"base_quantity" integer NOT NULL,
	"list_price_cents" integer NOT NULL,
	"unit_price_cents" integer NOT NULL,
	"line_cents" integer NOT NULL,
	CONSTRAINT "rider_sale_lines_quantity_min" CHECK ("rider_sale_lines"."quantity" > 0),
	CONSTRAINT "rider_sale_lines_base_min" CHECK ("rider_sale_lines"."base_quantity" > 0),
	CONSTRAINT "rider_sale_lines_prices_min" CHECK ("rider_sale_lines"."unit_price_cents" > 0)
);
--> statement-breakpoint
CREATE TABLE "rider_sales" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"assignment_id" uuid NOT NULL,
	"rider_id" uuid NOT NULL,
	"customer_id" uuid,
	"sale_key" text NOT NULL,
	"sold_at" timestamp NOT NULL,
	"total_cents" integer NOT NULL,
	"cash_received_cents" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "rider_sales_total_min" CHECK ("rider_sales"."total_cents" > 0),
	CONSTRAINT "rider_sales_cash_covers_total" CHECK ("rider_sales"."cash_received_cents" >= "rider_sales"."total_cents")
);
--> statement-breakpoint
ALTER TABLE "rider_sale_lines" ADD CONSTRAINT "rider_sale_lines_sale_id_rider_sales_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."rider_sales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rider_sale_lines" ADD CONSTRAINT "rider_sale_lines_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rider_sale_lines" ADD CONSTRAINT "rider_sale_lines_presentation_id_presentations_id_fk" FOREIGN KEY ("presentation_id") REFERENCES "public"."presentations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rider_sales" ADD CONSTRAINT "rider_sales_assignment_id_rider_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."rider_assignments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rider_sales" ADD CONSTRAINT "rider_sales_rider_id_riders_id_fk" FOREIGN KEY ("rider_id") REFERENCES "public"."riders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rider_sales" ADD CONSTRAINT "rider_sales_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rider_sale_lines_sale_idx" ON "rider_sale_lines" USING btree ("sale_id");--> statement-breakpoint
CREATE INDEX "rider_sale_lines_product_idx" ON "rider_sale_lines" USING btree ("product_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rider_sales_rider_key_unique" ON "rider_sales" USING btree ("rider_id","sale_key");--> statement-breakpoint
CREATE INDEX "rider_sales_assignment_idx" ON "rider_sales" USING btree ("assignment_id","sold_at");