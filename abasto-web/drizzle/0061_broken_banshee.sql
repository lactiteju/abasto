CREATE TABLE "product_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"icon" text NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "product_categories_name_unique" ON "product_categories" USING btree (lower("name"));--> statement-breakpoint
-- Backfill: one category per name already used by products (spellings that
-- differ only in case collapse into the most used one).
INSERT INTO "product_categories" ("name", "icon", "position")
SELECT "name",
	CASE lower("name") WHEN 'lácteos' THEN 'dairy' WHEN 'bebidas' THEN 'beverages' ELSE 'groceries' END,
	row_number() OVER (ORDER BY lower("name")) - 1
FROM (
	SELECT DISTINCT ON (lower(btrim("category"))) btrim("category") AS "name"
	FROM "products"
	WHERE btrim("category") <> ''
	GROUP BY btrim("category")
	ORDER BY lower(btrim("category")), count(*) DESC, btrim("category")
) AS "used";--> statement-breakpoint
UPDATE "products" SET "category" = "c"."name"
FROM "product_categories" AS "c"
WHERE lower(btrim("products"."category")) = lower("c"."name") AND "products"."category" <> "c"."name";
