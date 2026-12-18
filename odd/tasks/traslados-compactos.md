# Traslados: fila compacta + diálogo de detalle

## T1

En Inventario › Traslados (`abasto-web/src/modules/transfers/components/transfers-tab.tsx`) cada fila lista todos los productos amontonados. Cambiar a:

- Fila compacta: dirección y almacén ("Desde Tejupilco" / "Hacia Arcelia"), quién lo envió, resumen "N productos · M cajas", estado (badge), fecha, y un botón de ícono ojo (`aria-label="Ver carga"`) que abre el diálogo. Toda la fila también puede abrirlo (sin romper otros botones de la fila).
- Diálogo "Carga del traslado": encabezado con origen → destino, estado y fecha; tabla/lista con columnas Producto, SKU (si hay), Lote, Enviado, Recibido (si ya se recibió, marcando diferencias), en cajas y piezas como se muestra hoy. Ordenado por nombre. Scroll interno si es larga. Pie con total de cajas.
- Si el traslado está "En camino" y el usuario puede recibir, la acción de recibir sigue disponible (en la fila y/o en el diálogo), reutilizando `forms/receive-dialog.tsx`.
- Reutilizar los componentes de diálogo/tabla/botón ya usados en el proyecto (ui-sdk según AGENTS.md). Responsive.

Verificación: typecheck, `bun run build`, pruebas de transfers en verde; agregar prueba de render del resumen de la fila y del contenido del diálogo si existen pruebas de componentes similares.

### Diferido (T1)
- "M cajas": las líneas de traslado no traen presentación (caja/factor), por lo que el resumen y el diálogo muestran piezas (`N productos · M piezas`). Pendiente exponer pack en `TransferLineView`.
- Pruebas de servicios (DB) no ejecutadas; solo se tocó UI/labels.
