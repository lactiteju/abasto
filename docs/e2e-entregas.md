# Prueba E2E de Entregas (manual y automática)

Guía para probar de punta a punta el reparto a domicilio con las tres
superficies: consola web, app de clientes y app de repartidor.

## 0. Preparar

Con la base de desarrollo vacía:

```bash
cd abasto-web
OSRM_URL=http://127.0.0.1:55500 bun run db:seed   # imprime todos los accesos
```

Con una base que ya tiene datos (no borra ni sobrescribe nada, se puede repetir):

```bash
OSRM_URL=http://127.0.0.1:55500 bun run db:seed:delivery [Almacén]   # Tejupilco por defecto; Centro usa su perfil
```

`OSRM_URL` es opcional: sin él las rutas habituales quedan sin trayecto y la
seed lo avisa (se calcula luego desde Rutas). Servidor web en `:3200` y Expo web
en `:8081` (o la app en un dispositivo).

### Accesos (contraseña `abasto-2026`, o `SEED_PASSWORD`)

| Superficie        | Rol        | Usuario                                                                                   | Almacén   |
| ----------------- | ---------- | ----------------------------------------------------------------------------------------- | --------- |
| Consola web       | Dueño      | `dueno@abasto.local`                                                                      | Todos     |
| Consola web       | Encargado  | `laura@abasto.local`                                                                      | Tejupilco |
| Consola web       | Encargado  | `miguel@abasto.local`                                                                     | Arcelia   |
| App de clientes   | Cliente    | `donpepe`, `esquinita`, `sanchez`, `guero`, `luvianos`, `temasca`, `amatepec`, `sansimon` | Tejupilco |
| App de clientes   | Cliente    | `lospinos`, `aldama`, `sanmiguel`                                                         | Arcelia   |
| App de repartidor | Repartidor | `rosa`, `juan`                                                                            | Tejupilco |
| App de repartidor | Repartidor | `pedro`                                                                                   | Arcelia   |

La seed deja pedidos a domicilio pendientes de `donpepe`, `esquinita`, `luvianos`,
`temasca`, `amatepec`, `sansimon` y `lospinos`; `sanchez`, `guero`, `aldama` y
`sanmiguel` quedan libres para pedir desde la app. Cada cliente tiene su
dirección y pin de entrega cerca de su pueblo. La caja de Tejupilco queda abierta
(hace falta para liquidar).

## 1. Fecha de entrega

Un pedido hecho **antes del corte** (20:00, hora del almacén, configurable por el
dueño) se entrega **mañana**; después del corte, **pasado mañana**. El stock se
aparta desde el pedido y el cliente puede cancelar hasta el corte del día
anterior a la entrega. La app muestra la fecha al confirmar.

## 2. Flujo a domicilio (modelo B)

1. **Cliente pide** (app de clientes, p. ej. `sanchez`): elige Tejupilco, productos,
   «A domicilio», su ubicación → ve envío y fecha → confirma. El pedido queda
   _Reservado_ y _Pendiente_.
2. **Staff revisa** (consola, dueño o `laura`, módulo **Rutas** → pestaña
   _Pedidos_; los días con pedidos abiertos salen como botones, los atrasados en
   rojo con **Pasar a hoy**): pulsa **Revisar N pedidos**, baja la cantidad o quita
   lo que no hay, y **Marcar listo y seguir** hasta terminar. También se pueden
   elegir varios en la lista y **Marcar listos** de una vez.
3. **Asigna repartidor**: **Asignar N listos**, o elige algunos → **Asignar a repartidor**
   (`rosa` o `juan`; deben estar libres, sin reparto en ruta). Se calcula la ruta
   óptima con OSRM y los pedidos pasan a _Asignado_ (el repartidor los ve al salir). La pestaña _Salidas_ las lista
   y muestra su mapa por color.
4. **Para probar «hoy»**: la app del repartidor solo muestra las salidas de hoy,
   pero lo normal es entregar mañana. Mueve las entregas de días posteriores a hoy:

   ```bash
   cd abasto-web && bun run dev:advance-delivery [Almacén]
   ```

   Mueve planes y pedidos pendientes/en camino de fechas futuras a hoy (si ya hay
   un plan de hoy, une las salidas por repartidor; no recalcula el trayecto).

5. **Repartidor entrega** (app de repartidor, `rosa`): ve el mapa y la siguiente
   parada («Paga con $X → cambio $Y», Llamar, Navegar) → **Entregado** (efectivo
   precargado con el total) o **No entregado** con motivo. Sin señal, las marcas
   quedan en cola («Pendiente de enviar»). El repartidor no mueve caja ni stock.
6. **Staff liquida** (Rutas → _Pedidos_ o _Salidas_): **Liquidar entregas** del
   repartidor cuando regresa; la caja del almacén debe estar abierta. Aquí se
   registra el efectivo en caja y sale el stock; el pedido pasa a _Recogido_.
7. **Revisa**: Caja (movimiento de venta por el total), inventario (existencias
   descontadas, reservado liberado) y, en la app del cliente, el pedido
   _Entregado_.

## 3. Ruta habitual con venta en el camino (modelo A)

1. Consola → **Rutas** → **Nueva salida** → _Venta en ruta_: asigna a `juan` (o `rosa`) su **recorrido habitual**
   (_Ruta Poniente y Sur_ / _Ruta Norte y Oriente_) con una **carga** de
   productos (también: `RIDER=juan bun src/modules/riders/scripts/seed-rider-sales-demo.ts`).
   Un repartidor con carga libre en ruta no puede recibir pedidos a domicilio
   hasta liquidarla.
2. App de repartidor: mapa con el trayecto, marca puntos **Visitado** y usa
   **Vender** (cliente o «Público general», productos de la carga, efectivo y
   cambio). Todo con cola sin señal.
3. En Rutas → _Salidas_ aparece en el mapa la posición del repartidor y las ventas
   declaradas; al volver, **Liquidar** precarga lo regresado y el dinero entregado.

## 4. Prueba automática

Con el servidor dev corriendo (misma base que el script):

```bash
cd abasto-web
OSRM_URL=http://127.0.0.1:55500 bun run e2e:entregas
```

Variables: `BASE_URL` (`http://localhost:3200`), `E2E_WAREHOUSE`
(Tejupilco, luego Centro), `E2E_CUSTOMER` (`donpepe`), `E2E_RIDER` (`rosa`),
`SEED_PASSWORD`. Recorre: login de cliente → cotización → pedido a domicilio por
HTTP → staff (listo + asignar, servicios) → avanzar el día → login de repartidor →
`today` → marca Entregado (con reintento idempotente) → liquidar → verifica pedido
_Recogido_, un movimiento de caja por el total, stock descontado y que el cliente
lo ve _Entregado_. Sale con código 0 solo si todo pasa. Deja su pedido en la base,
así que se puede repetir; usa un repartidor sin carga libre en ruta.
