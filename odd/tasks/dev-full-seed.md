# Seed completa de dev (web y app móvil)

Un solo comando que reinicia una base de desarrollo y la deja lista para probar todo lo nuevo de la web y la app. Rama `dev`. El almacenamiento S3 no está configurado en staging: las fotos de demostración son URLs https.

## Specs

- S1 «Crea una seed para dev con todo lo nuevo que hemos agregado a la app para que se adapte chido y podamos probar». «mete todo lo necesario para probar la app mobile y lo nuevo de la web».
- S2 «aplica la seed aunque reinicies la db». Comando `bun run db:seed:dev` (`src/db/seed/run-dev.ts`). Reinicia solo con `--reset <nombre exacto de la base>`; sin él, sobre una base con datos, falla sin tocar nada. Rechaza `NODE_ENV=production` y bases cuyo nombre no termine en `dev` o `_test` ni sea `abasto` en localhost. El reinicio conserva las cuentas de dueño (`user` + `account`), nunca toca el esquema `drizzle`. Imprime accesos y notas como `run.ts`.
- S3 «O busca las urls de los productos en internet y ay». Las fotos son URLs https públicas y estables. `photo_key` acepta una URL https absoluta: al leer se devuelve tal cual, sin exigir S3. Con claves normales todo sigue igual. Subir fotos sigue exigiendo S3. Las listas sin ninguna clave S3 (vacías o solo con URLs) ya no fallan cuando S3 falta. Las 97 URLs de `product-images.ts` responden 200 con una imagen; se reemplazan las rotas.
- S4 Contenido (`src/db/seed/live-demo.ts`, después de `seedDatabase` y `seedOrdersDemo` en ambos almacenes), por los servicios reales y con `useClock` para fechas pasadas:
  - Sucursales: Don Pepe 3, Luvianos 2, Los Pinos 2, con horario, punto en el mapa y foto; una sin foto ni punto.
  - Repartidores con teléfono, más un tercero en Tejupilco, `carlos` («Carlos Demo»), con acceso y recorrido.
  - Salidas de Tejupilco: ayer liquidada (Rosa, con una parada no entregada y reprogramada); hoy en curso (Juan: 1 parada entregada con efectivo sin liquidar, el resto pendiente, ubicaciones recientes); hoy sin empezar (Rosa). Mañana: pedidos sin revisar y pedidos listos sin repartidor. Arcelia: hoy sin empezar (Pedro).
  - Venta en el camino: Carlos en ruta con carga y recorrido, 1 punto visitado, 2 ventas (una a cliente, una al público) y ubicaciones; además una carga anterior ya liquidada con merma.
  - Solicitudes de registro: Tejupilco 2 pendientes, 1 aprobada (con acceso a la app), 1 rechazada con motivo; Arcelia 1 pendiente.
  - Incidencias: 2 abiertas y 1 resuelta en Tejupilco, 1 abierta en Arcelia.
  - Productos destacados y «volver a pedir» con datos para los clientes con acceso.
  - Ningún dispositivo push (no se inventan tokens de Expo).

## Tasks

- T1 Fotos por URL (S3) — worker — 6209a6e
- T2 Seed completa, comando, pruebas y README (S1, S2, S4) — worker — 8c585f5
- T3 Aplicar a la base de staging y verificar — padre — hecho (22 dic)

## Log

- L1 (usuario, 22 dic 2026): «Crea una seed para dev con todo lo nuevo que hemos agregado a la app para que se adapte chido y podamos probar, aqui tambien quiero que apliques la seed aunque reinicies la db [URL de la base de dev omitida], mete todo lo necesario para probar la app mobile y lo nuevo de la web.»
- L2 (usuario): «O busca las urls de los productos en internet y ay»
- L3 Evidencia: staging respondió «El almacenamiento de imágenes no está configurado.» al subir una foto. Respaldo previo en `abasto-web/.backups/` (sin versionar).
- L4 Aplicada en staging el 22 dic (10 min 20 s): accesos del dueño, donpepe, juan, rosa y carlos con 200; salidas, solicitudes, incidencias y ventas comprobadas. Pantallas no revisadas a ojo. Revisión nativa de `origin/main..dev`: `lens_context_budget_exceeded`.
