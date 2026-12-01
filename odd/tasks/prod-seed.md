# Seed de producción desde la base de dev

Fuente (solo lectura, por Tailscale): `postgresql://lactiteju:<pass>@100.78.221.120:5433/lactiteju-db-dev` (la pass se pasa por env `DEV_DATABASE_URL`, nunca al repo).

Decisiones (usuario, 30 nov):
- Catálogo: solo productos **activos** (archived_at null, 73) con sus presentaciones, proveedores y almacenes (Tejupilco, Arcelia). Imágenes = image_url de dev tal cual.
- **Sin precios de venta** (presentation_prices vacía). Costos de proveedor del producto sí se conservan.
- Clientes: solo los 8 reales: Alberto Martínez Martínez, Baratero del Sur - Luvianos, Conasupo - Luvianos, Eliseo Estrada Avilés, Minimarket - Arcelia, Ranchero - Luvianos, San Pedrito - San Pedro Limón, Victor Martínez Jiménez. Sin acceso a tienda (user_id null).
- Usuarios: solo el dueño `admin@tejulacteos.store`, contraseña de `OWNER_PASSWORD` (nunca en el repo).
- Sin inventario, compras, ventas, caja, repartidores.
- Corre en producción solo sobre BD vacía (migrada); nunca borra.

## T1
1. Snapshot versionado en `abasto-web/src/db/seed/prod/` (JSON) exportado de dev con psql read-only.
2. `seed-prod.ts` + script `db:seed:prod` que lo carga con el owner vía `bootstrapOwner`.
3. Test contra BD de test.
