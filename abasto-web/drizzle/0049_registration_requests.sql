CREATE TABLE "registration_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_name" text NOT NULL,
	"contact_name" text NOT NULL,
	"phone" text NOT NULL,
	"email" text NOT NULL,
	"address" text NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"photo_key" text NOT NULL,
	"status" text DEFAULT 'Pendiente' NOT NULL,
	"reviewed_by" text,
	"reason" text,
	"customer_id" uuid,
	"push_token" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"reviewed_at" timestamp,
	CONSTRAINT "registration_requests_status" CHECK ("registration_requests"."status" in ('Pendiente', 'Aprobada', 'Rechazada'))
);
--> statement-breakpoint
ALTER TABLE "registration_requests" ADD CONSTRAINT "registration_requests_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registration_requests" ADD CONSTRAINT "registration_requests_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registration_requests" ADD CONSTRAINT "registration_requests_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "registration_requests_warehouse_idx" ON "registration_requests" USING btree ("warehouse_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "registration_requests_pending_email" ON "registration_requests" USING btree ("warehouse_id",lower("email")) WHERE "registration_requests"."status" = 'Pendiente';--> statement-breakpoint
CREATE UNIQUE INDEX "registration_requests_pending_phone" ON "registration_requests" USING btree ("warehouse_id","phone") WHERE "registration_requests"."status" = 'Pendiente';