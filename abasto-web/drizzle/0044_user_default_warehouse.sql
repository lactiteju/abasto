CREATE TABLE "user_warehouse_preferences" (
	"user_id" text PRIMARY KEY NOT NULL,
	"default_warehouse_id" uuid,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_warehouse_preferences" ADD CONSTRAINT "user_warehouse_preferences_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_warehouse_preferences" ADD CONSTRAINT "user_warehouse_preferences_default_warehouse_id_warehouses_id_fk" FOREIGN KEY ("default_warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE set null ON UPDATE no action;