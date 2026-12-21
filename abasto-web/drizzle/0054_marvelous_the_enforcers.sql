ALTER TABLE "routes" ADD COLUMN "color" text DEFAULT '#5b2a86' NOT NULL;--> statement-breakpoint
-- Backfill: give each warehouse's existing routes distinct palette colors, oldest first.
UPDATE "routes" SET "color" = (
  ARRAY['#5b2a86','#c81d4e','#0b6e8a','#c2570c','#2f7d32','#1d4ed8','#a1356b','#7a5a12']
)[ranked.n]
FROM (
  SELECT "id", ((row_number() OVER (PARTITION BY "warehouse_id" ORDER BY "created_at", "id") - 1) % 8) + 1 AS n
  FROM "routes"
) AS ranked
WHERE "routes"."id" = ranked."id";
