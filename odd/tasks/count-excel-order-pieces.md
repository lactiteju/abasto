# Excel de conteo + pedido por piezas

## T1 — Exportar conteo de inventario a Excel

- Hoy Inventario exporta «Conteo de inventario» en PDF (`abasto-web/src/modules/inventory/lib/inventory-count-pdf.ts`, `exportCountPdf` en `components/inventory-page.tsx`).
- Agregar «Exportar Excel» junto al PDF con el mismo contenido: encabezado (negocio, almacén, fecha), agrupado por proveedor, columnas Producto, SKU, Existencia (cajas), Caducidad, Conteo (vacía).
- Mismo estilo que los Excel existentes (`abasto-web/src/modules/reports/lib/monthly-results-xlsx*`, ExcelJS cargado dinámicamente al hacer clic). Reutilizar helpers de estilo existentes si los hay; no duplicar.
- Prueba bun del constructor de filas/hoja si el patrón existente tiene pruebas.

## T2 — Pedido al proveedor por cajas y piezas

- En «Nuevo pedido al proveedor» (Por recibir), la columna Cantidad hoy solo acepta cajas. Agregar un segundo input «Piezas» por producto para pedir piezas sueltas además de cajas (p.ej. 3 cajas + 5 piezas).
- Total de piezas de la línea = cajas × piezas por caja + piezas sueltas; el costo y totales se calculan con eso. Validar piezas enteras ≥ 0; una línea con 0 cajas y 0 piezas no cuenta.
- Revisar que el modelo de datos del pedido (servidor, schema) soporte la cantidad en piezas; si guarda cajas, adaptarlo sin romper pedidos existentes ni la recepción.
- Mostrar correctamente pedidos con piezas sueltas donde se listan/reciben.
- Pruebas bun del servicio/cálculo.

## T3 — Recibir pedido por cajas y piezas

- La recepción (`abasto-web/src/modules/inventory/services/supplier-reception.ts`, `forms/reception-dialog.tsx`, `receiveOrderInput` en `lib/inventory-inputs.ts`) solo acepta cajas enteras. Agregar piezas sueltas a recibido y dañado (y extras/reposiciones si aplica), reutilizando `forms/quantity-fields.tsx`.
- El servidor convierte a piezas (cajas × factor + piezas); faltante = pedido en piezas − recibido − dañado. Un pedido de 3 cajas + 5 pz recibido completo no deja faltante.
- El detalle del pedido (`lib/order-detail-rows.ts`, `forms/order-detail-dialog.tsx`) muestra recibido/faltante/dañado como «N cajas + M pz».
- Quitar `supplierOrderInput`/`editSupplierOrderInput` sin uso de `lib/inventory-inputs.ts` (y sus pruebas).
- Compatibilidad: entradas sin piezas se comportan igual que hoy. Pruebas bun.

## T4 — Extras y reposiciones por cajas y piezas

- En la recepción, los extras y las reposiciones (`services/reception-extras.ts`, `services/supplier-balance.ts`, sus inputs en `lib/inventory-inputs.ts`, UI en `forms/reception-*.tsx` y borrador en `lib/reception-*.ts`) solo aceptan cajas. Agregar piezas sueltas con el mismo patrón de T3 (`QuantityFields compact`, conversión cajas × factor + piezas en servidor).
- Saldos con el proveedor y su presentación muestran «N cajas + M pz» donde hoy muestran cajas.
- Compatibilidad: sin piezas, igual que hoy. Pruebas bun.

## T5 — Editar pedido apartado (mostrador): buscador por SKU y precios

- Pantalla: editar un pedido reservado en mostrador (`abasto-web/src/modules/counter/components/order-add-products.tsx` y relacionados).
- El buscador para agregar productos debe encontrar también por SKU (y códigos/SKUs alternos si el catálogo los tiene), igual que otros buscadores del sistema.
- Cada línea del pedido muestra su precio (unitario de la presentación y subtotal de la línea), y el total se ve. Las líneas existentes muestran el precio fijado al reservar; los productos nuevos el precio cotizado actual.
- Pruebas bun de la lógica de búsqueda/precio si aplica.

## T6 — Saldos con el proveedor en cajas + piezas en todas las vistas

- `components/supplier-pendings-tab.tsx`, `forms/order-dialog.tsx`, `forms/return-dialog.tsx`, `forms/scrap-dialog.tsx`, `lib/pending-return.ts`: mostrar lo que se debe como «N cajas + M pz» usando `owedQuantity` (ya expuesto por `services/supplier-pendings.ts`) en lugar de `owedBoxes` redondeado.

## T7 — Fecha del pedido en la lista de mostrador

- En Ventas/mostrador, la lista de pedidos (`abasto-web/src/modules/counter/components/order-list.tsx` y relacionados) agrega una columna «Fecha» con la fecha y hora en que se creó el pedido (p.ej. «Hoy 2:48 p. m.», «Ayer …» o «02 dic 2026 …», según el helper de fechas que ya use la app), para distinguir a simple vista los de hoy.
- Si el dato no llega al cliente, exponerlo desde el servidor del mostrador. Pruebas bun del formato si aplica.

## T8 — El precio de venta siempre viene del catálogo

Decisión del dueño: al entrar al inventario un lote solo guarda su costo; el precio de venta siempre se toma del catálogo vigente (precio estándar del almacén y reglas de precio por cliente/ruta que ya existan).

- Dejar de leer `lots.sale_price_cents` en todos los cálculos de precio: repartos (`modules/riders/services/assignments.ts` `allocationRows`, `recharge.ts`), pedidos/mostrador (`modules/orders/services/order-allocation.ts` y quien use `salePriceCents`), traspasos y cualquier otro lector. El precio sale del catálogo vigente en el momento de la operación.
- Dejar de escribirlo en recepción, compras, traspasos (`lotSalePrice` en `inventory/services/reception-lots.ts`, `supplier-reception.ts`, `reception-extras.ts`, etc.). Mantener la columna (nullable o sin uso) para no romper datos; no hace falta migración salvo que la columna sea NOT NULL — en ese caso, migración que la haga nullable.
- Precios ya congelados donde corresponde (asignación de reparto `rider_allocations.priceCents`, líneas de pedido reservado) siguen igual: se fijan al asignar/reservar, no al recibir.
- Quitar avisos/UI que muestren o comparen el precio del lote, si existen.
- Actualizar pruebas bun afectadas y agregar: cambiar el precio estándar después de recibir un lote ⇒ el siguiente reparto y el siguiente pedido usan el precio nuevo.

## T9 — Excel de Reportes › Repartos falla

- En producción, Reportes › Repartos (semana del 30 nov al 6 dic, Tejupilco, LALA, día Jue 3) al pulsar «Descargar Excel» muestra «No se pudo generar el archivo. Intenta de nuevo: si sigue igual, avisa a soporte.». Antes funcionaba. Sospecha: regresión de cambios recientes (T8 quitó `salePriceCents` de lotes; T2–T4 piezas sueltas en pedidos/recepción) o datos nuevos (piezas sueltas, precio null).
- Reproducir con una prueba bun que genere el Excel con datos equivalentes, encontrar la causa y corregirla. No ocultar el error: el archivo debe generarse.

## T10 — Nueva venta: no permitir capturar más de lo disponible

- En Ventas › Nueva venta (`abasto-web/src/modules/counter/components/new-order-dialog.tsx`, y el editor de pedido `order-add-products.tsx`), los inputs Cajas/Piezas aceptan cualquier número (p.ej. 10342 piezas con 100 disponibles). Hoy solo se muestra el aviso «Pides N piezas en total y solo hay M disponibles» (`lib/order-stock.ts`).
- El cliente dice que esto «ya estaba corregido»: revisar historial (`git log -p` de esos archivos y `lib/order-stock*`) por un tope que se haya perdido y restaurarlo.
- Comportamiento: al escribir, el valor se limita a lo disponible del producto (considerando cajas × factor + piezas y las otras presentaciones del mismo producto), y no se puede guardar el pedido si excede. Mantener el aviso.
- Pruebas bun de la lógica de tope.

## T11 — Nota de carga del reparto (Imprimir carga)

- La hoja impresa desde Repartos › ⋯ › «Imprimir carga» (nota de carga, ver commit 762e170 y `modules/riders`) hoy lista una fila por presentación (p.ej. «Café Latte … (caja de 28)» y otra «… (pieza)»), con CANT, ARTÍCULO, PRECIO, IMPORTE.
- Cambios pedidos por el cliente:
  1. Una fila por producto con columnas separadas **Cajas** y **Piezas** (las piezas sueltas además de las cajas), para poder contar la carga. Conservar precio/importe del producto (suma de sus presentaciones) y el total general.
  2. Al final de cada fila, recuadros vacíos para anotar a mano al regresar la ruta: **Regresó cajas**, **Regresó piezas** y **Merma**.
  3. Que siempre se imprima en **una sola hoja** (carta): tipografía y alto de fila compactos; si hay muchos productos, escalar para que quepa.
- Pruebas bun de la agrupación por producto (cajas + piezas, importes).

## T12 — Nota de carga: columnas como la hoja en papel del cliente

- La hoja en papel que usa el cliente («NOTA DE SALIDA») termina con columnas en blanco **DEVOLUCIONES**, **MERMA** y **TOTAL A LIQUIDAR**, y un recuadro de encabezado «TOTAL A LIQUIDAR».
- En `abasto-web/src/modules/riders/lib/load-note.ts` y `load-note-pdf.ts` (T11): las columnas en blanco quedan **DEVOLUCIÓN CAJAS**, **DEVOLUCIÓN PIEZAS**, **MERMA** y una nueva **TOTAL A LIQUIDAR** (en blanco, más ancha para escribir un monto). Agregar al final de la hoja, junto al total, un recuadro en blanco «TOTAL A LIQUIDAR».
- Debe seguir cabiendo en una sola hoja carta (comprobar con PDF de 30 y 70 productos). Actualizar pruebas.

## T13 — Nota de carga horizontal y precio separado

- En la hoja impresa real, la columna PRECIO («$683.76 / $24.42») y los nombres de producto se cortan.
- `abasto-web/src/modules/riders/lib/load-note.ts` y `load-note-pdf.ts`: imprimir en **carta horizontal** (landscape), una sola hoja.
- Separar PRECIO en dos columnas: **PRECIO CAJA** y **PRECIO PIEZA** (vacío/«—» si el producto no lleva esa presentación). Aprovechar el ancho extra para que el ARTÍCULO no se corte (o permitir 2 líneas) y que ningún monto se trunque.
- Mantener CAJAS, PIEZAS, IMPORTE y las columnas en blanco DEVOLUCIÓN CAJAS, DEVOLUCIÓN PIEZAS, MERMA, TOTAL A LIQUIDAR, y el recuadro TOTAL A LIQUIDAR.
- Comprobar con PDFs de 20, 30 y 50 productos con nombres largos y montos de 5 cifras: 1 página (`pdfinfo`) y sin texto truncado (revisar render con `pdftoppm`). Actualizar pruebas.

## T14 — Conteo de inventario sin lo que va en reparto

- La hoja «Conteo de inventario» (PDF `abasto-web/src/modules/inventory/lib/inventory-count-pdf.ts` y Excel `inventory-count-xlsx.ts`, generadas desde `components/inventory-page.tsx` con `rows: stock`) muestra en Existencia también las piezas que los repartidores llevan cargadas en repartos abiertos (en ruta). El dueño quiere contar solo lo que queda físicamente en bodega.
- Averiguar cómo se reflejan las asignaciones de reparto abiertas en `ProductStock` / lotes (¿`on_hand` incluye lo cargado y va en `reserved`? ¿otro campo?) y hacer que la Existencia de la hoja de conteo (PDF y Excel) descuente lo que va en carga en repartos abiertos. Que no descuente apartados de pedidos de mostrador, solo repartos, salvo que sean el mismo mecanismo (en ese caso reportarlo).
- La Caducidad mostrada debe corresponder a lo que queda en bodega si el dato lo permite; si no, dejarla igual y reportarlo.
- No cambiar la pantalla de Inventario ni los cálculos de stock del sistema, solo la hoja de conteo. Pruebas bun.

## T15 — Conteo de inventario en una sola hoja

- El PDF «Conteo de inventario» (`abasto-web/src/modules/inventory/lib/inventory-count-pdf.ts` y su renderizado vía `modules/reports/lib/pdf-render`) sale en 2 hojas para Alpura. El cliente quiere que cada impresión quepa en una sola hoja carta vertical.
- Título y encabezado más pequeños y compactos, filas más bajas (la existencia «N cajas + M piezas» en una línea si cabe), y si aun así no cabe, escalar tipografía/alto de fila hasta que quepa (mismo enfoque que `modules/riders/lib/load-note-pdf.ts`). Si el render es compartido con otros reportes, no cambiar los demás.
- Conservar el cambio T14 (existencia sin lo que va en ruta). Comprobar con PDFs de 25, 40 y 60 productos con `pdfinfo` (1 página) y revisar el render con `pdftoppm`. Pruebas bun.

## T16 — «Editar venta» en repartos liquidados (solo dueño)

- En Ventas (mostrador) los pedidos recogidos tienen en su menú ⋯ «Editar venta» (buscar su implementación en `abasto-web/src/modules/counter`: qué permite cambiar, cómo ajusta inventario, caja y reportes, y cómo restringe por rol).
- El cliente quiere la misma acción en Repartos › Repartos de hoy, en el menú ⋯ de un reparto **liquidado** (junto a Ver productos, Imprimir nota, Preparar siguiente reparto), visible y permitida **solo para el dueño/administrador**.
- Editar la liquidación: corregir por producto lo que regresó (cajas/piezas) y la merma, y el dinero entregado; recalcular vendido, importe, diferencia; ajustar inventario (la diferencia de regreso/merma), los movimientos del ledger (append-only: compensar, no actualizar), la caja/corte y los reportes, de forma coherente con cómo se liquida hoy (`modules/riders/services/assignments.ts`, `forms/settle-dialog.tsx`). Reutilizar el diálogo de liquidación en modo edición si es viable.
- Validar en servidor con la política de acceso (rol owner). Concurrencia: bloquear el reparto/lotes como en la liquidación. Rechazar si el resultado dejaría un lote negativo.
- Pruebas bun: editar sube/baja regreso y merma con inventario y ledger cuadrando; dinero entregado corregido refleja la diferencia; no-dueño recibe forbidden; reparto no liquidado no se puede editar.

## T17 — Nota de remisión de liquidación: por producto y original + copia en una hoja

- La nota de remisión que se imprime al liquidar un reparto (`abasto-web/src/modules/riders/lib/settlement-note.ts`, `hooks/use-settlement-note.ts`, render compartido `remission-note-pdf` o similar) hoy lista una fila por presentación («… (caja de 12)» y «… (pieza)») y sale en 2 hojas: Original en una y Copia en otra.
- Cambios:
  1. Una fila por producto con columnas ARTÍCULO, CAJAS, PIEZAS, PRECIO CAJA, PRECIO PIEZA, IMPORTE (importe = suma de sus presentaciones; «-» si no lleva esa presentación), como `load-note.ts` / `load-note-pdf.ts`.
  2. Original y Copia en **una sola hoja carta vertical**, cada una en media hoja, con línea punteada de corte al centro. Cada mitad conserva encabezado (folio, fecha, repartidor, almacén), marca Original/Copia, TOTAL, sello LIQUIDADO y «Recibí de conformidad».
  3. Si no cabe, reducir escala dentro de cada mitad hasta que quepa (como load-note-pdf).
- Si el render de remisión es compartido con otras notas (p.ej. mostrador), no cambiar las otras.
- Comprobar con PDFs de 15, 27 y 40 productos: `pdfinfo` 1 página, revisar render con `pdftoppm`. Pruebas bun de la agrupación.
