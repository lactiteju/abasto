# Desktop port (`abasto-desktop`)

App de escritorio Tauri, 100% local, sin nube, un solo perfil, un solo almacén, Windows.

## Decisiones

- App nueva `abasto-desktop` en el workspace; `abasto-web` no se toca.
- Arranque: copiar `abasto-web` y recortar (código duplicado aceptado).
- Arquitectura: Tauri (webview) + sidecar del servidor actual compilado con Bun + PGlite (Postgres embebido). Se conservan Drizzle, migraciones y triggers.
- Un solo almacén: la tabla queda con un registro y se oculta el selector (limpieza posterior opcional).
- Un solo perfil: sin login, usuarios ni roles.
- Fotos: carpeta local de la app, la base guarda la ruta; compresión al subir.
- Plataforma: Windows (instalador NSIS/MSI).

## Se elimina

- Tienda en línea (`/tienda`, `modules/store`), cuentas de cliente con login.
- Traspasos (`modules/transfers`).
- Auth y roles (better-auth, `modules/access`, `login`, `api/auth`, `create-owner`, validación de rol en `server-actor`/`boundary`).
- Variantes por rol de reportes, tableros (`overview`/`executive` se fusionan) y navegación.
- Docker y deploy.

## Se conserva

Catálogo, inventario, precios, mostrador, caja, reportes (PDF/Excel), configuración, importación de productos,
apartados capturados en mostrador, clientes con condiciones, repartos.

## Se agrega

Respaldo automático y manual (USB) con restauración, migraciones al arrancar con respaldo previo,
asistente de primer arranque, instalador Windows.

## Tareas

- [ ] T1 Prueba de concepto: Tauri arranca el sidecar Bun con PGlite y corre las migraciones (validar compatibilidad de PGlite con triggers y `FOR UPDATE`).
- [ ] T2 Copiar `abasto-web` a `abasto-desktop` y registrar el workspace.
- [ ] T3 Recortar tienda, traspasos, auth y roles; un solo almacén; fusionar tableros y reportes.
- [ ] T4 Apartados desde mostrador (sin tienda): captura por el personal, congela precio, reserva stock, vence.
- [ ] T5 Fotos locales: subida, compresión, miniatura, servido desde la app; migrar imágenes del seed.
- [ ] T6 Respaldos y restauración (base + fotos), respaldo previo a migraciones.
- [ ] T7 Asistente de primer arranque (datos del negocio y almacén).
- [ ] T8 Empaquetado e instalador Windows.
