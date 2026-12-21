CREATE TABLE "delivery_plan_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"rider_id" uuid NOT NULL,
	"color" text NOT NULL,
	"rider_assignment_id" uuid,
	"geometry" jsonb,
	"distance_km" double precision,
	"duration_min" double precision,
	"computed_at" timestamp,
	CONSTRAINT "delivery_plan_runs_path_consistent" CHECK (("delivery_plan_runs"."geometry" is null) = ("delivery_plan_runs"."computed_at" is null) and ("delivery_plan_runs"."geometry" is null) = ("delivery_plan_runs"."distance_km" is null) and ("delivery_plan_runs"."geometry" is null) = ("delivery_plan_runs"."duration_min" is null))
);
--> statement-breakpoint
CREATE TABLE "delivery_plan_stops" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"status" text DEFAULT 'Pendiente' NOT NULL,
	"reason" text,
	"cash_reported_cents" integer,
	"marked_at" timestamp,
	CONSTRAINT "delivery_plan_stops_position_min" CHECK ("delivery_plan_stops"."position" >= 0),
	CONSTRAINT "delivery_plan_stops_status_check" CHECK ("delivery_plan_stops"."status" in ('Pendiente', 'Entregado', 'No entregado')),
	CONSTRAINT "delivery_plan_stops_cash_min" CHECK ("delivery_plan_stops"."cash_reported_cents" is null or "delivery_plan_stops"."cash_reported_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "delivery_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"delivery_date" date NOT NULL,
	"status" text DEFAULT 'Borrador' NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"confirmed_at" timestamp,
	CONSTRAINT "delivery_plans_status_check" CHECK ("delivery_plans"."status" in ('Borrador', 'Confirmado')),
	CONSTRAINT "delivery_plans_confirmed_consistent" CHECK (("delivery_plans"."status" = 'Confirmado') = ("delivery_plans"."confirmed_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "delivery_plan_runs" ADD CONSTRAINT "delivery_plan_runs_plan_id_delivery_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."delivery_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_plan_runs" ADD CONSTRAINT "delivery_plan_runs_rider_id_riders_id_fk" FOREIGN KEY ("rider_id") REFERENCES "public"."riders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_plan_runs" ADD CONSTRAINT "delivery_plan_runs_rider_assignment_id_rider_assignments_id_fk" FOREIGN KEY ("rider_assignment_id") REFERENCES "public"."rider_assignments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_plan_stops" ADD CONSTRAINT "delivery_plan_stops_run_id_delivery_plan_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."delivery_plan_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_plan_stops" ADD CONSTRAINT "delivery_plan_stops_order_id_order_deliveries_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order_deliveries"("order_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_plans" ADD CONSTRAINT "delivery_plans_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_plans" ADD CONSTRAINT "delivery_plans_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_plan_runs_plan_rider_unique" ON "delivery_plan_runs" USING btree ("plan_id","rider_id");--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_plan_stops_order_unique" ON "delivery_plan_stops" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "delivery_plan_stops_run_idx" ON "delivery_plan_stops" USING btree ("run_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_plans_warehouse_date_unique" ON "delivery_plans" USING btree ("warehouse_id","delivery_date");