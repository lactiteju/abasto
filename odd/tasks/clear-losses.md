# Limpiar mermas

Cliente: cuando se recoge la basura, el administrador debe poder limpiar la lista de Mermas.

## T1 — Botón «Limpiar mermas» (solo administrador)

- En la pestaña Mermas del inventario (`abasto-web/src/modules/inventory/components/losses-tab.tsx`), un botón «Limpiar mermas» visible solo para el rol administrador/dueño (usar la política de acceso existente en `#/modules/access/lib/policy`).
- Abre un diálogo de confirmación; al confirmar, oculta TODAS las mermas visibles del almacén actual.
- Ocultar ≠ anular: las piezas NO regresan al inventario; `lots.on_hand` y la suma del ledger no cambian.
- Los reportes de pérdidas/costos (módulo reports, p.ej. supplier-recovery) siguen contando esas mermas.
- Persistencia: columna nullable nueva (p.ej. `cleared_at` timestamp) en `stock_movements` con migración drizzle, o tabla equivalente; la lista de mermas filtra las limpiadas. Las mermas nuevas posteriores siguen apareciendo.
- Servicio en `services/`, server fn en `server/inventory.ts`, acción en `hooks/use-inventory-actions.ts`, diálogo en `forms/`.
- Prueba bun: limpiar deja la lista vacía, on_hand igual, ledger igual; una merma nueva después sí aparece; un no-administrador recibe error de autorización.
