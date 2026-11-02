# Auditoría `/admin/audit`: búsqueda libre y orden por columna, pedido al backend

El front de `/admin/audit` quiere que la persona pueda **buscar por cualquier dato** de la fila y
**ordenar por cualquier columna**, como ya ocurre en la lista de usuarios. Hoy ninguno de los dos
endpoints lo permite, y hacerlo en el navegador solo afectaría a las filas de la página visible
(10 a 50 de, por ejemplo, 82), lo que engaña. El front se implementa cuando los dos estén en `develop`.

Decisiones ya tomadas del lado del front:

- La búsqueda y el orden se resuelven en el servidor, sobre todo el historial filtrado.
- El front manda el texto y el orden como parámetros; no filtra ni ordena en el navegador.
- Cambiar el texto o el orden vuelve a la primera página.

---

## Issue 1: Backoffice, `GET /backoffice/audit`

**Repositorio:** backoffice-service

### Problema

- `resource` solo coincide con la **clave exacta** (`PAR-13`). No se puede buscar por nombre del
  parámetro, tipo de evento, persona responsable ni valor.
- El orden es fijo: lo más nuevo primero.

### Qué se pide

- `q` (texto, opcional): coincidencia parcial, sin distinguir mayúsculas ni tildes, sobre clave,
  nombre del registro (`summary_label`), tipo de evento, responsable y valores anterior/nuevo.
  Se combina con los filtros actuales (`resource`, `actorId`, `eventType`, `from`, `to`) con AND.
- `sort` (opcional): `<campo>,<asc|desc>`. Campos: `occurred_at`, `actor_id`, `event_type`,
  `summary_label`, `entity_key`. Sin `sort`: `occurred_at,desc` (como hoy).
- `total` y `next_offset` deben reflejar el filtro y el orden pedidos.

### Criterios de aceptación

- `q=umbral` devuelve solo filas que lo contienen, y `total` cuenta solo esas.
- `sort=entity_key,asc` ordena todo el historial filtrado, no solo la página.
- Un campo de `sort` desconocido responde 400, no se ignora.

---

## Issue 2: users-service, `GET /api/users/admin/audit`

**Repositorio:** `2026-P4-BE/tpi-users`

### Problema

Solo filtra por `entity`, `entity_id`, `actor`, `from` y `to`. No hay texto libre y el orden es
siempre el más nuevo primero.

### Qué se pide

- `q` (texto, opcional): coincidencia parcial, sin distinguir mayúsculas ni tildes, sobre nombre y
  email de la cuenta afectada y del responsable, legajo, módulo y campos modificados.
  Combina con AND con los filtros actuales.
- `sort` (opcional): `<campo>,<asc|desc>`. Campos: `changed_at`, `actor`, `action`, `entity`,
  `subject`. Sin `sort`: `changed_at,desc`.
- `total` coherente con `q`. Mismo tope `(page + 1) * size <= 10.000`.

### Criterios de aceptación

- `q=ana` devuelve solo entradas donde Ana es responsable o cuenta afectada.
- `sort=actor,asc` ordena todo el log filtrado.
- Un campo de `sort` desconocido responde 400.

---

## Qué hace el front cuando lleguen

1. `AuditQuery` y `UserAuditQuery` suman `q` y `sort`; `buildAuditParams` y `buildUsersAuditParams` los envían.
2. Un campo de búsqueda general en cada toolbar, con debounce de 300 ms.
3. Columnas con `sortable: true` y `(sortChange)` conectado al servidor (hoy hay `TODO(ui-kit#K2)`).
4. Tests de ambos servicios y de las dos páginas.
