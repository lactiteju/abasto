Welcome to your new TanStack Start app!

# Getting Started

To run this application:

```bash
bun install
bun --bun run dev
```

# Database and tests

Postgres 17 runs in Docker (`docker-compose.yml`) as two services: `db` (port 55450, database `abasto`, durable volume) for development and `db-test` (port 55451, database `abasto_test`, in memory with fsync off) for tests. `db-test` starts empty every time it is recreated.

```bash
bun run db:up     # start both Postgres services and wait until they are healthy
bun run db:migrate
bun run test      # bun test against abasto_test
bun run db:down   # stop it (data stays in the abasto-db volume)
```

Set these in `.env.local`:

```bash
DATABASE_URL=postgresql://abasto:abasto@localhost:55450/abasto
TEST_DATABASE_URL=postgresql://abasto:abasto@localhost:55451/abasto_test
```

`TEST_DATABASE_URL` is optional (that value is the default). Tests refuse to run against a database whose name does not end in `_test`, and they apply the migrations in `drizzle/` before running.

# Routing (OSRM)

Rider routes are computed by a self-hosted [OSRM](https://project-osrm.org) (car profile, MLD) with the Estado de México + Guerrero map. Map data is never committed (`osrm-data/` is git-ignored).

```bash
scripts/osrm-prepare.sh                      # download, merge, extract, partition, customize (needs docker + curl; idempotent, FORCE=1 rebuilds)
docker compose --profile routing up -d osrm  # serves http://localhost:55500 (the profile keeps `db:up` unaffected)
```

Preparing needs a few GB of RAM; it can run directly on the server (~7 GB free is enough) or on a dev machine, copying `osrm-data/` over. Then set `OSRM_URL` (optional; routing fails with a clear error when absent):

```bash
OSRM_URL=http://localhost:55500
```

# Object storage (product photos)

Photos live in an S3-compatible bucket: RustFS locally (`rustfs` service) and Cloudflare R2 in production; same client, different env. `docker compose up -d --wait rustfs && docker compose up rustfs-init` starts RustFS (S3 API on `127.0.0.1:55480`, console on `127.0.0.1:55481`, user `abasto-dev` / `abasto-dev-secret`, data in the `abasto-media` volume) and `rustfs-init` creates the `abasto-media` bucket with anonymous read (safe to re-run).

Set these in `.env.local` (all but `S3_REGION` and `S3_FORCE_PATH_STYLE` are required; uploads fail with "El almacenamiento de imágenes no está configurado." otherwise):

```bash
S3_ENDPOINT=http://127.0.0.1:55480
S3_REGION=us-east-1            # default "auto" (R2)
S3_BUCKET=abasto-media
S3_ACCESS_KEY_ID=abasto-dev
S3_SECRET_ACCESS_KEY=abasto-dev-secret
S3_PUBLIC_BASE_URL=http://127.0.0.1:55480/abasto-media   # where apps read objects, no trailing slash
S3_FORCE_PATH_STYLE=true       # default true; "false" for virtual-host style
```

A phone cannot reach `127.0.0.1`: use the machine's LAN address in `S3_PUBLIC_BASE_URL` when testing photos on a device. For R2 use the account endpoint, the bucket's public (custom) domain as `S3_PUBLIC_BASE_URL`, and `S3_REGION=auto`.

In Catálogo, editing a product shows "Foto del producto" under "Más detalles": upload (JPG/PNG/WebP, up to 5 MB, type checked by content), replace or remove. The browser posts the file to `POST /api/products/:id/image` (`DELETE` removes it); the server checks the session and `catalog.manage`, uploads to `products/<id>/<uuid>.<ext>`, sets `products.imageUrl` to the public URL and deletes the replaced object. No resizing: no image library is installed.

### Push notifications (Expo)

Pushes go through Expo's service (`https://exp.host/--/api/v2/push/send`). Events are written to the `push_outbox` table inside the business transaction and sent right after commit; a minute-by-minute sweep (Nitro plugin `src/server/push-scheduler.ts`) sends "por vencer"/"vencido" and retries failures. Env (all optional):

```
EXPO_PUSH_ENABLED=true            # default off: the sender only logs, nothing leaves the machine
EXPO_ACCESS_TOKEN=                # only if the Expo project enforces push security
PUSH_EXPIRY_REMINDER_HOURS=3      # hours before expiry for "apartado por vencer" (default 3)
PUSH_SCHEDULER_DISABLED=true      # turn the in-process sweep off (e.g. run it elsewhere)
```

# Building For Production

To build this application for production:

```bash
bun --bun run build
```

## Styling

This project uses [Tailwind CSS](https://tailwindcss.com/) for styling.

### Removing Tailwind CSS

If you prefer not to use Tailwind CSS:

1. Remove the demo pages in `src/routes/demo/`
2. Replace the Tailwind import in `src/styles.css` with your own styles
3. Remove `tailwindcss()` from the plugins array in `vite.config.ts`
4. Remove `@tailwindcss/vite` and `tailwindcss` from `package.json`

## Linting & Formatting

This project uses [eslint](https://eslint.org/) and [prettier](https://prettier.io/) for linting and formatting. Eslint is configured using [tanstack/eslint-config](https://tanstack.com/config/latest/docs/eslint). The following scripts are available:

```bash
bun --bun run lint
bun --bun run format
bun --bun run check
```

## Deploy with Nitro

This project uses Nitro as a generic server adapter, so it can run on any Node-compatible host.

```bash
bun run build
node .output/server/index.mjs
```

The build output is a self-contained Node server. To deploy, push the `.output/` directory to your host (Render, Fly.io, your own VPS, etc.) and run the server command above.

For host-specific presets (Vercel, Netlify, Cloudflare, AWS Lambda, etc.) and tuning, see https://v3.nitro.build/deploy.

## T3Env

- You can use T3Env to add type safety to your environment variables.
- Add Environment variables to the `src/env.mjs` file.
- Use the environment variables in your code.

### Usage

```ts
import { env } from '#/env'

console.log(env.VITE_APP_TITLE)
```

## Accounts and roles

Better Auth stores users and sessions in Postgres (`src/db/auth-schema.ts`). Public sign-up is disabled: the owner creates staff accounts and assigns them to warehouses as `manager` (one role per warehouse; the owner sees everything).

1. Set `BETTER_AUTH_SECRET` in `.env.local` (`bunx --bun @better-auth/cli secret` generates one).
2. Create the first owner once:

   ```bash
   bun run auth:create-owner --name "Nombre" --email dueno@example.com
   ```

   The password is read from `OWNER_PASSWORD` or asked interactively (at least 8 characters). A second run fails with `Ya existe un dueño registrado.`

## Seed data

`bun run db:seed` loads a sample business into the development database through the real services: four warehouses (Tejupilco, Arcelia, Luvianos, Amatepec) each with its own manager, suppliers LALA (folio key L) and Alpura (folio key A), eighteen dairy products with official brand photos and per-warehouse prices, lots with expiry dates, customers with credit and commercial rules, orders in every state, open and closed cash drawers, an abono, a pending credit authorization, an overdue balance and transfers.

- It only runs on an empty database. An owner created with `auth:create-owner` is reused; otherwise it creates `dueno@abasto.local`.
- Every seeded user gets the password in `SEED_PASSWORD` (default `abasto-2026`); the command prints the users.
- It refuses to run when `NODE_ENV=production` and never deletes data. To start over, recreate the development database (for example `docker compose down -v`, `bun run db:up`, `bun run db:migrate`), which erases all of its data.

### Delivery demo (store app, rider app, Entregas)

`db:seed` also leaves home delivery ready to try end to end: delivery on (cutoff 20:00), Tejupilco (18.906, -100.152) and Arcelia with coordinates and distance rings, customers with store login and a delivery pin around Tejupilco, Luvianos, Temascaltepec, Amatepec and San Simón, riders `rosa`/`juan` (Tejupilco) and `pedro` (Arcelia) with app login and a habitual route, and a few pending delivery orders. The command prints every login (web console, customer app, rider app); all use `SEED_PASSWORD`. Set `OSRM_URL` (for example `http://127.0.0.1:55500`) to also compute the routes' paths; without it they are skipped with a note.

- `bun run db:seed:delivery [Warehouse]` adds only this demo to a database that already has data (idempotent, never deletes or overwrites; `Centro` uses the Tejupilco profile).
- `bun run db:seed:orders [Warehouse...]` adds a batch of 12 orders per warehouse (default Arcelia and Tejupilco) covering every state of Ventas: reserved, about to expire, expired, paid, cancelled, and deliveries without rider, late, assigned, on the way and delivered. Every run adds more; it only works on a local database and opens the drawer when it is closed.
- `bun run dev:advance-delivery [Warehouse]` moves later delivery plans and orders to today so the rider app shows them.
- `bun run e2e:entregas` runs the automated flow against a running dev server (`BASE_URL`, default `http://localhost:3200`). Manual guide: `docs/e2e-entregas.md`.

### Full development seed (web and mobile apps)

`bun run db:seed:dev` loads `db:seed`, a batch of `db:seed:orders` for Tejupilco and Arcelia and a live demo: branches, outings, a rider selling on the road, registration requests, incidents and order history. Photos are public https URLs, so S3 is not needed to see them (uploading still needs it).

```sh
DATABASE_URL=... OSRM_URL=http://127.0.0.1:55500 bun run db:seed:dev
DATABASE_URL=... bun run db:seed:dev --reset <database name>
```

- Without `--reset` it fails, changing nothing, on a database with data. `--reset` needs the exact database name and deletes everything except the owner accounts (and the business identity); migrations are untouched.
- It refuses `NODE_ENV=production` and any database whose name does not end in `dev` or `_test` (or is not `abasto` on localhost).
- Without a reachable `OSRM_URL` it still finishes, but route paths and rider outings are skipped with a note.
- Every login gets `SEED_PASSWORD` (default `abasto-2026`); the command prints them. An existing owner keeps their password.

| Login | Where | What to try |
| --- | --- | --- |
| `dueno@abasto.local` (or your owner) | Web | Entregas (yesterday settled, today on the road, tomorrow to review), live map, registration requests, incidents, rider loads and settlement |
| `laura@abasto.local` / `miguel@abasto.local` | Web | The same, limited to Tejupilco / Arcelia |
| `donpepe` | Customer app | Three branches, featured products, «volver a pedir», incidents |
| `luvianos`, `lospinos` | Customer app | Branches and, for `luvianos`, a resolved incident |
| `lupita` | Customer app | A customer approved from a registration request |
| `juan` | Rider app | Outing in progress: cash pending, stops to mark |
| `rosa` | Rider app | Outing of today not started; yesterday's is settled |
| `pedro` | Rider app | Arcelia outing not started |
| `carlos` | Rider app | Route sales: load, visited points, declared sales |

### Production seed

`bun run db:seed:prod` loads the real starting data from the versioned snapshot in `src/db/seed/prod/*.json` (exported from dev): 2 warehouses (Tejupilco, Arcelia), 2 suppliers (LALA, Alpura), the 73 active products with their 144 presentations and supplier costs, the 8 real customers, the business identity, and the owner. No sale prices, stock, purchases, sales, cash or store accounts.

1. Migrate the target database: `DATABASE_URL=... bun run db:migrate` (or let the container entrypoint do it).
2. `DATABASE_URL=... OWNER_PASSWORD=... bun run db:seed:prod [--name "Administrador"] [--email admin@tejulacteos.store]`

- Allowed with `NODE_ENV=production`, but only on an empty, migrated database (no users included); it never deletes anything. Catalog rows load in one transaction, then the owner is created. Fails if `OWNER_PASSWORD` is missing or too short.
- It is **not** bundled in the production Docker image (the Dockerfile only ships the `migrate` and `create-owner` scripts). Run it from a checkout of the repo against the prod database over Tailscale, setting `DATABASE_URL` for that command only.

## Routing

This project uses [TanStack Router](https://tanstack.com/router) with file-based routing. Routes are managed as files in `src/routes`.

### Adding A Route

To add a new route to your application just add a new file in the `./src/routes` directory.

TanStack will automatically generate the content of the route file for you.

Now that you have two routes you can use a `Link` component to navigate between them.

### Adding Links

To use SPA (Single Page Application) navigation you will need to import the `Link` component from `@tanstack/react-router`.

```tsx
import { Link } from '@tanstack/react-router'
```

Then anywhere in your JSX you can use it like so:

```tsx
<Link to="/about">About</Link>
```

This will create a link that will navigate to the `/about` route.

More information on the `Link` component can be found in the [Link documentation](https://tanstack.com/router/v1/docs/framework/react/api/router/linkComponent).

### Using A Layout

In the File Based Routing setup the layout is located in `src/routes/__root.tsx`. Anything you add to the root route will appear in all the routes. The route content will appear in the JSX where you render `{children}` in the `shellComponent`.

Here is an example layout that includes a header:

```tsx
import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'My App' },
    ],
  }),
  shellComponent: ({ children }) => (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <header>
          <nav>
            <Link to="/">Home</Link>
            <Link to="/about">About</Link>
          </nav>
        </header>
        {children}
        <Scripts />
      </body>
    </html>
  ),
})
```

More information on layouts can be found in the [Layouts documentation](https://tanstack.com/router/latest/docs/framework/react/guide/routing-concepts#layouts).

## Server Functions

TanStack Start provides server functions that allow you to write server-side code that seamlessly integrates with your client components.

```tsx
import { createServerFn } from '@tanstack/react-start'

const getServerTime = createServerFn({
  method: 'GET',
}).handler(async () => {
  return new Date().toISOString()
})

// Use in a component
function MyComponent() {
  const [time, setTime] = useState('')

  useEffect(() => {
    getServerTime().then(setTime)
  }, [])

  return <div>Server time: {time}</div>
}
```

## API Routes

You can create API routes by using the `server` property in your route definitions:

```tsx
import { createFileRoute } from '@tanstack/react-router'
import { json } from '@tanstack/react-start'

export const Route = createFileRoute('/api/hello')({
  server: {
    handlers: {
      GET: () => json({ message: 'Hello, World!' }),
    },
  },
})
```

## Data Fetching

There are multiple ways to fetch data in your application. You can use TanStack Query to fetch data from a server. But you can also use the `loader` functionality built into TanStack Router to load the data for a route before it's rendered.

For example:

```tsx
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/people')({
  loader: async () => {
    const response = await fetch('https://swapi.dev/api/people')
    return response.json()
  },
  component: PeopleComponent,
})

function PeopleComponent() {
  const data = Route.useLoaderData()
  return (
    <ul>
      {data.results.map((person) => (
        <li key={person.name}>{person.name}</li>
      ))}
    </ul>
  )
}
```

Loaders simplify your data fetching logic dramatically. Check out more information in the [Loader documentation](https://tanstack.com/router/latest/docs/framework/react/guide/data-loading#loader-parameters).

# Learn More

You can learn more about all of the offerings from TanStack in the [TanStack documentation](https://tanstack.com).

For TanStack Start specific documentation, visit [TanStack Start](https://tanstack.com/start).

## Rutas (mapa)

El editor de `/rutas` usa MapLibre GL. Con `VITE_MAPTILER_KEY` (opcional, variable de cliente) carga el estilo _streets_ de MapTiler. Sin ella cae a teselas raster públicas de OpenStreetMap, **solo aceptable como respaldo de desarrollo** (no para producción, ver la política de uso de OSM). Trazar y optimizar rutas además requiere `OSRM_URL`.
