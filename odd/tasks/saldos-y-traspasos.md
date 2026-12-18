# Saldos por almacén y traspasos en dos pasos

## T1 — Saldos de proveedores por almacén

Hoy `listSupplierPendings(actor)` (abasto-web/src/modules/inventory/server/inventory-secondary.ts) devuelve los saldos de todos los almacenes. Deben mostrarse solo los del almacén seleccionado: cada saldo pertenece al almacén del pedido a proveedor que lo originó (`purchaseId` → pedido → almacén). Saldos sin pedido: decidir con la evidencia del esquema y documentarlo. Liquidar, descontar y créditos aplicados al siguiente pedido deben respetar el mismo almacén. Revisar y actualizar el comentario de supplier-balance.ts que dice que el saldo es del proveedor.

Además, en inventory-secondary.ts el almacén se resuelve con `pickWarehouse` sin la preferencia personal, mientras que inventory.ts usa `resolveActiveWarehouse`. Usar la misma resolución en ambos para que los paneles secundarios no muestren otro almacén.

## T2 — Traspasos en dos pasos

Hoy al crear un traspaso el producto llega de inmediato al destino. Nuevo flujo:
- Al enviar, el producto sale del almacén origen y el traspaso queda "En camino". Aún no suma al destino.
- El destino ve los traspasos en camino y confirma la recepción por línea: todo, o la cantidad que llegó.
- Lo que no llegó regresa al almacén origen. Que quede registrado en el traspaso (enviado contra recibido).
- Estados: En camino → Recibido (o Recibido parcial). Los traspasos ya existentes quedan como Recibido.
- Permisos: confirma quien opera el almacén destino.
- Migración de base de datos si hace falta, con su prueba.

Verificación: typecheck, build de producción (`bun run build`) y pruebas de inventory y transfers en verde, más pruebas nuevas de ambos cambios.

## Notas de implementación (T1/T2)

- T1: el saldo pertenece al almacén del pedido de origen; un origen sin pedido no pertenece a ningún almacén (no sale en listas por almacén; solo el dueño lo liquida). Hoy ninguna ruta de código crea uno.
- T2: se conservan los valores guardados `En tránsito` / `Recibido con diferencia` (los usa `catalog/services/product-archive.ts`, fuera del alcance); en pantalla se muestran como «En camino» / «Recibido parcial». Sin migración de BD: `transfer_lines` ya guarda enviado/recibido y `transfer_return` ya existe.
- Diferido: renombrar los estados en la BD (requiere tocar catalog/product-archive.ts); los traslados `Recibido con diferencia` anteriores no devuelven su faltante al origen (era existencia en ningún lado); `supplier-recovery.test.ts` (reports) sigue llamando `listSupplierPendings` sin almacén (admite omitirlo).
