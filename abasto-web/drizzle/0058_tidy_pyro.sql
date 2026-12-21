ALTER TABLE "order_deliveries" ADD COLUMN "ready_at" timestamp;--> statement-breakpoint
ALTER TABLE "order_deliveries" ADD COLUMN "ready_by" text;--> statement-breakpoint
ALTER TABLE "order_deliveries" ADD CONSTRAINT "order_deliveries_ready_by_user_id_fk" FOREIGN KEY ("ready_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_deliveries" ADD CONSTRAINT "order_deliveries_ready_consistent" CHECK (("order_deliveries"."ready_at" is null) = ("order_deliveries"."ready_by" is null));