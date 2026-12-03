CREATE TABLE "cleared_losses" (
	"movement_id" uuid PRIMARY KEY NOT NULL,
	"cleared_at" timestamp DEFAULT now() NOT NULL,
	"cleared_by" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cleared_losses" ADD CONSTRAINT "cleared_losses_cleared_by_user_id_fk" FOREIGN KEY ("cleared_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;