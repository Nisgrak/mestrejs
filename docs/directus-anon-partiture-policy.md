# Backup + cambio: permiso de lectura anónima sobre `partiture` (Directus)

> Fecha: 2026-07-10 · Tema: un anónimo puede **enumerar los IDs** de las partituras
> (`GET /items/partiture` → 200, campo `id`) y, con esos IDs, ver el contenido
> vía `/api/partitures/[id]`.
>
> ## CONCLUSIÓN (tras verificación + intención de producto)
> **NO hay fuga de datos privados.** Verificado con pruebas reales:
> - Una partitura `private` (sistema nuevo): NO se enumera, NO se lee directa (403),
>   NO se ve por la ruta de app (403). Totalmente cerrada.
> - Lo único enumerable/visible son las `public` (86) + las `null` legacy (1.085),
>   que **por intención del producto deben seguir siendo públicas** (las antiguas se
>   crearon cuando todo era público; se quiere conservar ese acceso).
> - Que `canRead()` trate `visibility null` como pública es, por tanto, el
>   comportamiento **deseado** → **NO cambiar `canRead()`**.
>
> Único punto abierto (decisión de producto, no de seguridad): si molesta que se pueda
> **listar/scrapear** el conjunto de partituras públicas, cerrar la lectura anónima en
> Directus (abajo). Eso corta la enumeración y NO afecta a la visualización (la ruta de
> app usa el token de servidor). Si no molesta, no hace falta tocar nada.

## IMPORTANTE — dependencia descubierta: la creación anónima escribía directa a Directus

Cerrar la lectura anónima **rompió el guardado anónimo**: `createPartiture()` creaba con el
SDK de Directus desde el navegador, y el SDK **lee de vuelta** el item creado → sin permiso
de lectura, fallaba (y el toast lo disfrazaba de "Sin conexión").

**Fix aplicado (código):** la creación anónima se enruta por `POST /api/partitures`
(`server/api/partitures.post.ts`) con el **token de servidor**. Como Directus fija
`user_created` al usuario del token al crear, se reajusta con un PATCH a `null` (anónimo)
o al id real (logueado). Los usuarios **logueados siguen creando por su token** (sin cambios).

Verificado end-to-end contra el Directus real: anónimo crea (`user_created=null`,
`visibility=public`), recarga por `/api/partitures/[id]` → 200. `updatePartiture` es solo
de logueados (el anónimo siempre clona, `songStore.user === undefined`), así que no depende
de la lectura anónima.

### SECUENCIA para re-cerrar la enumeración (orden obligatorio)
1. **Desplegar** este código a producción (la ruta `POST /api/partitures` debe existir en prod).
2. Solo entonces, en la UI: **Public → partiture → Read = No Access**.
3. Verificar en incógnito: crear + recargar una partitura (debe funcionar) y que
   `GET /items/partiture` da 401/403.

> Si se cierra la lectura ANTES de desplegar, el guardado anónimo vuelve a romperse.

## Estado ANTES del cambio (observado desde fuera, sin admin)

Rol **Public** sobre colección `partiture`:
- **Read: PERMITIDO**, pero limitado al campo `id` (cualquier otro campo → `FORBIDDEN`).
- **Filtro de fila (confirmado por el owner):** `visibility = 'public'  _OR_  visibility is empty (null)`.
  (NO hay cláusula por `user_created`.)
- Colecciones hermanas `page`, `page_partiture`, `directus_users`: **403** para anónimo (correcto).

### Conteos reales (MCP, solo lectura) — 2026-07-10
- Total: **1.228**
- `visibility` vacía (legacy, anterior al campo): **1.085**
  - con dueño (`user_created` no nulo): **231**  ← EXPUESTAS indebidamente
  - sin dueño (anónimas): **854**  (públicas por diseño)
- `private`: 56 · `public`: 86 · `password`: 1
- El filtro anónimo casa 86 (public) + 1.085 (empty) = **1.171** filas enumerables.

> Nota: el campo `visibility` es reciente; las primeras partituras no lo tenían (de ahí los 1.085 en null).

⚠️ **BACKUP MANUAL REQUERIDO (hazlo tú antes de tocar, no puedo leerlo yo):**
En Settings → Access Policies → **Public** → Permissions → **partiture** → **Read**,
apunta / haz captura de:
1. El **Item Permissions** (filtro de fila) exacto — el JSON del filtro.
2. Los **Field Permissions** (lista de campos permitidos — se espera solo `id`).
3. Cualquier **Validation** o **Presets** si los hubiera.

Pega ese JSON aquí abajo antes de aplicar el cambio, para poder revertir con exactitud:

Filtro de fila actual (confirmado por el owner):
```json
{
  "_or": [
    { "visibility": { "_eq": "public" } },
    { "visibility": { "_null": true } }
  ]
}
```
Field Permissions actuales: solo `id` (los demás campos → FORBIDDEN para anónimo).

> Para REVERTIR: volver a crear el permiso **Read** de Public sobre `partiture` con este
> mismo filtro y con Field Permissions = `id`.

## Cambio a aplicar (UI de Directus)

Objetivo: que el anónimo **no pueda leer/enumerar** `partiture` directamente, sin romper
la app (el contenido público se sirve por `/api/partitures/[id]` con el token de servidor,
y crear/guardar anónimo son acciones **create/update**, no **read**).

Pasos:
1. **Settings** (rueda dentada) → **Access Policies**.
2. Abre la policy **Public**.
3. En la lista de permisos, localiza la colección **`partiture`**.
4. En la acción **Read**, pulsa para **eliminar el permiso de lectura** (icono de papelera
   / "No Access"). Deja `partiture` con Read = **No Access**.
   - NO toques **Create** ni **Update** de `partiture` (los necesita el flujo anónimo).
   - NO toques `page`, `page_partiture` ni `directus_users`.
5. **Save**.

## Verificación (la hago yo desde fuera tras guardar)

- `GET /items/partiture?limit=1` → debe pasar de **200** a **401/403**.
- `GET /items/partiture/<id>` (anónimo) → **401/403**.
- Ruta de app `POST /api/partitures/<id-público>` → debe **seguir devolviendo** el contenido (200).

## Verificación manual recomendada (tú, en navegador incógnito)

Confirmar que el flujo **anónimo** sigue intacto:
1. Abre la app sin login, crea una partitura, comprueba que **guarda** sin error.
2. Recarga / vuelve a abrirla por su URL → debe **cargar** el contenido.
   (El código ya contempla que Directus devuelva solo el `id` al crear sin permiso de lectura,
   `utils/partiture.ts` → `typeof newPartiture[0] === 'string'`.)

Si algo del flujo anónimo se rompe, revertir (abajo).

## Revert

Volver a Settings → Access Policies → **Public** → **partiture** → **Read** y re-crear el
permiso con el filtro y campos guardados en el bloque de BACKUP de arriba
(filtro de fila + Field Permissions = `id`).
