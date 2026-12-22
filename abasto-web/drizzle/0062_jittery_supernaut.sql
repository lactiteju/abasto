CREATE TABLE "customer_branches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"name" text NOT NULL,
	"address" text NOT NULL,
	"hours" text DEFAULT '' NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"photo_key" text,
	"position" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "customer_branches_location_pair" CHECK (("customer_branches"."latitude" is null and "customer_branches"."longitude" is null) or ("customer_branches"."latitude" between -90 and 90 and "customer_branches"."longitude" between -180 and 180 and "customer_branches"."latitude" is not null and "customer_branches"."longitude" is not null))
);
--> statement-breakpoint
ALTER TABLE "customer_branches" ADD CONSTRAINT "customer_branches_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "customer_branches_customer_idx" ON "customer_branches" USING btree ("customer_id");--> statement-breakpoint
-- One branch per non-blank address. customers.addresses stays untouched.
INSERT INTO "customer_branches" ("customer_id", "name", "address", "position", "photo_key")
WITH entries AS (
  SELECT
    c."id" AS customer_id,
    c."name" AS customer_name,
    btrim(a.address, E' \t\r\n') AS address,
    (row_number() OVER (PARTITION BY c."id" ORDER BY a.ordinality))::int AS number,
    count(*) OVER (PARTITION BY c."id") AS total
  FROM "customers" c
  CROSS JOIN LATERAL unnest(c."addresses") WITH ORDINALITY AS a(address, ordinality)
  WHERE btrim(a.address, E' \t\r\n') <> ''
)
SELECT
  e.customer_id,
  CASE WHEN e.total = 1 THEN e.customer_name ELSE 'Sucursal ' || e.number END,
  e.address,
  e.number - 1,
  (
    SELECT r."photo_key"
    FROM "registration_requests" r
    WHERE r."customer_id" = e.customer_id
      AND r."status" = 'Aprobada'
      AND (btrim(r."address", E' \t\r\n') = e.address OR e.total = 1)
    ORDER BY (btrim(r."address", E' \t\r\n') = e.address) DESC, r."created_at" DESC
    LIMIT 1
  )
FROM entries e;
