# Selector global de almacén

Objetivo: el almacén activo se elige en UN solo lugar, el header del shell de consola (abasto-web), y todas las pantallas lo usan. Se eliminan los dropdowns locales de almacén.

## T1 — Implementación

- Selector en el header (barra superior junto al botón de sidebar), con ícono de almacén y nombre visible. Solo para usuarios con acceso a varios almacenes; si hay uno solo, se muestra como texto o se oculta.
- La fuente de verdad es una cookie (p. ej. `abasto_almacen`) que el servidor lee para resolver el almacén cuando no llega `warehouseId`. Ya existen `src/modules/warehouses/services/active-warehouse.ts` y `preferred-warehouse.ts`: hay que reutilizarlos o extenderlos, no duplicarlos. Si la cookie falta o apunta a un almacén inválido, se usa el default (`warehouses.is_default`) y, si no hay default, el primero.
- El menú del selector permite "Usar como predeterminado" (usa la acción existente de set-default de warehouses; solo el rol owner).
- El param `?almacen=` se mantiene por compatibilidad (enlaces profundos desde Almacenes, Inicio y reportes): si viene, tiene prioridad y actualiza la cookie.
- Al cambiar el almacén se invalida el router (`router.invalidate()`) para que se recarguen los loaders.
- Si hay cambios sin guardar en un formulario, confirmar antes de cambiar (puede ser un registro simple de "dirty" con `beforeunload`-style confirm). Si es muy invasivo, documentarlo como pendiente.
- Se quitan los selectores locales de almacén en Catálogo, Inventario (warehouse-summary "Estás consultando"), Mostrador, Repartos y Clientes. El texto contextual ("Precio estándar en Tejupilco") se queda.
- Los reportes de owner con la opción "Todos los almacenes" y los traspasos origen→destino se quedan como están (son excepciones a propósito). Tienda (storefront público) no se toca.
- Respetar permisos: un manager limitado a su almacén no puede elegir otro.

Verificación: typecheck, lint y las pruebas existentes de los módulos afectados en verde; agregar pruebas de la resolución de almacén (cookie > default > primero, prioridad del query param).

## T1 — Pendientes (diferidos)

- Confirmación por cambios sin guardar al cambiar de almacén (no hay registro de "dirty"; cambiar de almacén remonta la página y descarta el borrador).
- `modules/pricing/components/warehouse-select.tsx` quedó sin uso; borrarlo.
- Las preferencias personales (`user_warehouse_preferences`, ★ en Ventas) se quitaron de la UI; sigue como nivel de resolución (query > cookie > preferencia > default > primero). Decidir si se elimina la tabla.
- Pruebas de resolución cubren `pickWarehouse` (puro); no hay prueba de la cookie en sí (requiere contexto de request).
