CREATE TABLE "rider_locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rider_id" uuid NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"accuracy" double precision,
	"recorded_at" timestamp NOT NULL,
	"received_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "rider_locations_coordinates_range" CHECK ("rider_locations"."latitude" between -90 and 90 and "rider_locations"."longitude" between -180 and 180)
);
--> statement-breakpoint
CREATE TABLE "route_point_visits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"assignment_id" uuid NOT NULL,
	"point_id" uuid NOT NULL,
	"visited_at" timestamp NOT NULL,
	"mark_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user" DROP CONSTRAINT "user_role_check";--> statement-breakpoint
ALTER TABLE "riders" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "rider_locations" ADD CONSTRAINT "rider_locations_rider_id_riders_id_fk" FOREIGN KEY ("rider_id") REFERENCES "public"."riders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "route_point_visits" ADD CONSTRAINT "route_point_visits_assignment_id_rider_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."rider_assignments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "route_point_visits" ADD CONSTRAINT "route_point_visits_point_id_route_points_id_fk" FOREIGN KEY ("point_id") REFERENCES "public"."route_points"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rider_locations_rider_recorded_idx" ON "rider_locations" USING btree ("rider_id","recorded_at");--> statement-breakpoint
CREATE UNIQUE INDEX "route_point_visits_assignment_point_unique" ON "route_point_visits" USING btree ("assignment_id","point_id");--> statement-breakpoint
ALTER TABLE "riders" ADD CONSTRAINT "riders_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "riders" ADD CONSTRAINT "riders_user_id_unique" UNIQUE("user_id");--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_role_check" CHECK ("user"."role" in ('owner', 'staff', 'customer', 'rider'));