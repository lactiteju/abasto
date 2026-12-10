DROP INDEX "presentation_prices_current_idx";--> statement-breakpoint
ALTER TABLE "presentation_prices" ADD COLUMN "channel" text DEFAULT 'counter' NOT NULL;--> statement-breakpoint
CREATE INDEX "presentation_prices_current_idx" ON "presentation_prices" USING btree ("warehouse_id","presentation_id","channel","effective_from");--> statement-breakpoint
ALTER TABLE "presentation_prices" ADD CONSTRAINT "presentation_prices_channel_check" CHECK ("presentation_prices"."channel" in ('counter', 'route'));