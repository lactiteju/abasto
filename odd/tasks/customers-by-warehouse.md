# Clientes por almacén

Petición: los clientes actuales son de Tejupilco; los nuevos de Arcelia (almacén aún no creado) solo deben verse en Arcelia.

## T1 — Ligar clientes a un almacén y filtrar por almacén activo

- `customers.warehouse_id` uuid NOT NULL FK → `warehouses.id`, con índice.
- Migración: agregar columna nullable, backfill de todos los clientes existentes al almacén llamado "Tejupilco" (case-insensitive; si no existe, al almacén `is_default`), luego NOT NULL. Actualizar `drizzle/meta` de forma consistente (preferir `bun run db:generate` y editar el SQL generado para el backfill).
- Listado, búsqueda, detalle de clientes y selectores de cliente (mostrador, pedidos, etc.) filtran por el almacén activo del usuario, siguiendo el mecanismo de almacén activo que ya usan otros módulos (inventario, pedidos). Owner ve el almacén seleccionado; staff solo almacenes asignados. Cliente de otro almacén → no encontrado.
- Crear cliente: se asigna al almacén activo.
- Seeds (dev y prod) y tests actualizados; tests nuevos del filtrado.

Aceptación: typecheck, lint y tests de customers/counter/orders/store en verde.
