CREATE TABLE "route_points" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"route_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"label" text DEFAULT '' NOT NULL,
	CONSTRAINT "route_points_position_min" CHECK ("route_points"."position" >= 0),
	CONSTRAINT "route_points_coordinates_range" CHECK ("route_points"."latitude" between -90 and 90 and "route_points"."longitude" between -180 and 180)
);
--> statement-breakpoint
CREATE TABLE "routes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"name" text NOT NULL,
	"default_rider_id" uuid,
	"active" boolean DEFAULT true NOT NULL,
	"geometry" jsonb,
	"distance_km" double precision,
	"duration_min" double precision,
	"computed_at" timestamp,
	"created_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "routes_name_not_blank" CHECK (length(btrim("routes"."name")) > 0),
	CONSTRAINT "routes_path_consistent" CHECK (("routes"."geometry" is null) = ("routes"."computed_at" is null) and ("routes"."geometry" is null) = ("routes"."distance_km" is null) and ("routes"."geometry" is null) = ("routes"."duration_min" is null)),
	CONSTRAINT "routes_path_min" CHECK (("routes"."distance_km" is null or "routes"."distance_km" >= 0) and ("routes"."duration_min" is null or "routes"."duration_min" >= 0))
);
--> statement-breakpoint
ALTER TABLE "rider_assignments" ADD COLUMN "route_id" uuid;--> statement-breakpoint
ALTER TABLE "route_points" ADD CONSTRAINT "route_points_route_id_routes_id_fk" FOREIGN KEY ("route_id") REFERENCES "public"."routes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routes" ADD CONSTRAINT "routes_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routes" ADD CONSTRAINT "routes_default_rider_id_riders_id_fk" FOREIGN KEY ("default_rider_id") REFERENCES "public"."riders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routes" ADD CONSTRAINT "routes_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "route_points_route_position_unique" ON "route_points" USING btree ("route_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "routes_warehouse_name_unique" ON "routes" USING btree ("warehouse_id",lower("name"));--> statement-breakpoint
CREATE INDEX "routes_warehouse_idx" ON "routes" USING btree ("warehouse_id","active");--> statement-breakpoint
ALTER TABLE "rider_assignments" ADD CONSTRAINT "rider_assignments_route_id_routes_id_fk" FOREIGN KEY ("route_id") REFERENCES "public"."routes"("id") ON DELETE no action ON UPDATE no action;