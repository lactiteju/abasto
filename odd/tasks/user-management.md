# Gestión de usuarios para producción

Objetivo: el dueño (único, creado con `auth:create-owner`) crea y gestiona encargados y clientes desde la web, con **nombre de usuario + contraseña**.

Decisiones:
- Login por nombre de usuario (plugin `username` de Better Auth). El correo deja de ser obligatorio para staff/customer (usar correo sintético interno si la tabla lo exige, nunca visible). El dueño puede seguir entrando por correo.
- Contraseña: el admin la escribe o se genera; se muestra **solo al crear o resetear** (copiar). Se guarda cifrada; nunca recuperable.
- Resetear contraseña revoca todas las sesiones del usuario.
- Desactivar: bloquea login y revoca sesiones; reactivable.
- Eliminar: solo si el usuario no tiene historial referenciado (FK / tablas append-only); si lo tiene, error claro sugiriendo desactivar.
- Sin registro público (`disableSignUp` se mantiene). Sin email/reset por correo.

## Tareas
- T1 Encargados (staff): username login; crear con usuario+contraseña; editar nombre/usuario; resetear contraseña; desactivar/reactivar; eliminar con guarda. UI en la sección de Usuarios. Tests de servicio.
- T2 Clientes: en la ficha del cliente, acceso con usuario+contraseña (en vez de correo); resetear; desactivar/reactivar acceso; eliminar acceso con guarda. Login de tienda por usuario. Tests.
- T3 Pantalla de login acepta usuario (o correo para el dueño).
