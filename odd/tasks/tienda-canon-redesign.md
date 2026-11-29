# Tienda: rediseño "B2B estándar" (canon)

Decisión del usuario (impeccable, ronda de dirección, key 09a112b4): **canon**, build code-led.
Vara de calidad: Mercado Libre / Amazon Business y Shopify B2B / Faire.
Intocable: paleta de la empresa (frambuesa #c81d4e, ciruela #5b2a86/#4a2670, crema #fff8f0, tokens `st-*` de `store.css`).
Fotos: protagonistas (con respaldo de monograma si faltan o fallan).
Verdad de producto (PRODUCT.md): precios y disponibilidad por almacén, nunca cantidades exactas; apartado, se recoge y paga en el almacén, vence; un almacén a la vez y siempre visible; teléfono primero, toques ≥44px, contraste a la luz del día.

## Errores del diseño actual a corregir
1. Botones "+" rellenos frambuesa en cada presentación (ruido). 2. Píldora "Disponible" repetida. 3. Precios no alineados. 4. Caja sin contenido ni precio por pieza. 5. Agotados ocupan lo mismo que disponibles. 6. Alturas de tarjeta desiguales. 7. Contenedor pegado a la izquierda. 8. Selector de almacén parece deshabilitado. 9. Estado vacío del pedido sobrecargado. 10. Riel de marcas con barras de proporción sin valor; "Lácteos" repetido en cada tarjeta.

## T1 — Catálogo canon (escritorio y teléfono)

Layout ≥1024px: contenedor `max-w-[1360px] mx-auto`. Barra lateral izquierda (~232px) de filtros sobre crema, sin panel tintado: sección **Marca** (lista de opciones con conteo, seleccionada en ciruela; sin barras de extensión), sección **Categoría** (solo si hay >1), y un interruptor/checkbox **Ocultar agotados** (estado local o en search params, como ya se manejen los filtros). Centro: barra de herramientas con búsqueda grande + conteo "97 productos". Cuadrícula de tarjetas `repeat(auto-fill,minmax(210px,1fr))` (3–4 columnas junto al pedido). Derecha: panel de pedido sticky (~340px).

Teléfono: almacén en fila compacta, búsqueda, chips horizontales de marca (y categoría), cuadrícula de 2 columnas, barra de pedido fija abajo (existente).

Tarjeta de producto (una acción por tarjeta):
- Foto protagonista: área cuadrada blanca, `object-contain`, padding; respaldo = monograma grande en tinte ciruela. Agotado total: foto atenuada + insignia "Agotado" sobre la foto.
- Nombre 15px semibold, `line-clamp-2` con altura mínima de 2 líneas (alturas iguales). Marca debajo en muted (sin categoría repetida; nunca un "eyebrow" encima del nombre).
- Selector segmentado de presentación (Pieza | Caja …) cuando hay >1; si el modelo `StorePresentation` trae piezas por caja, mostrar "Caja ×N" y "$x.xx/pza"; si no existe el dato, NO inventarlo.
- Precio de la presentación elegida: 20px, tabular, ciruela-tinta oscura.
- Disponibilidad: "Disponible" como texto pequeño en verde sin píldora; "Pocas" píldora ámbar; "Agotado" píldora muted. La palabra siempre impresa.
- Acción: botón "Agregar" de ancho completo, contorno frambuesa (borde + texto frambuesa, fondo blanco; hover tinte frambuesa). Tras agregar se convierte en `QuantityStepper` (entrada tecleable). Agotado: botón deshabilitado "Agotado". Sin "+" relleno.
- Mantener `aria-label` con producto y presentación; foco visible ciruela.

Almacén: `WarehousePicker` como control blanco con borde visible (no gris), etiqueta real "Recoges en", ayuda corta "Precios y existencias de este almacén".

Panel de pedido (`PickListPanel`): encabezado "Tu pedido" + "Recoges en {almacén}" sin banda tintada pesada; estado vacío simple (icono lucide + "Aún no agregas productos" + una línea), sin caja punteada; total y frase de apartado siempre visibles; botón primario frambuesa "Revisar y apartar". Renombrar "Hoja de surtido"/"Hoja vacía" a "Tu pedido" en panel, barra móvil y hoja del carrito (solo textos visibles y aria-labels).

Craft: elevación declarada una vez (borde 1px `st-line` en tarjetas, sin sombra+borde), radios 12–16px, tabular nums en precios, sin eyebrows, sin glass/gradientes, motion corta con ease-out y `motion-reduce`. Contraste ≥4.5:1.

Aceptación: `bun run typecheck` (o `tsc`), lint y tests existentes del módulo store pasan; capturas escritorio 1440×900 y móvil 390×844 de http://localhost:3000/tienda (dev server ya corre en :3000) guardadas en `abasto-web/.impeccable/review/canon-*.png`; actualizar `abasto-web/DESIGN.md` para describir el nuevo sistema "B2B estándar" (reemplaza "Soft Rack-Bay", conserva la paleta).
