# Reportes siguen al almacén activo

## T1

Hoy Reportes (owner: `abasto-web/src/modules/reports/components/owner/owner-reports-page.tsx`, `owner-toolbar.tsx`; también resultados del mes `monthly/monthly-results-page.tsx` y semanal de repartidores `rider-weekly/rider-weekly-page.tsx`) abre con "Todos los almacenes" cuando no hay `?almacen=`, aunque arriba esté elegido Arcelia. Eso confunde.

- Sin `?almacen=` en la URL, Reportes usa el almacén activo de la barra superior (`warehouseNav.selectedId` en el contexto del router, ver `src/routes/__root.tsx`).
- "Todos los almacenes" sigue disponible en el filtro de Reportes y se representa con un valor explícito (p. ej. `?almacen=todos`), que el servidor trata como sin filtro. No debe cambiar el almacén activo de la barra.
- Elegir un almacén en el filtro de Reportes no cambia la cookie global (es un filtro local de reportes) — salvo que ya ocurra por `?almacen=` en root `beforeLoad`; en ese caso, no escribir la cookie con `todos`.
- Encargados limitados a su almacén: sin cambios.
- Enlaces existentes con `?almacen=<id>` siguen funcionando.

Verificación: typecheck, `bun run build`, pruebas de reports en verde y pruebas nuevas del valor por defecto y de `todos`.
