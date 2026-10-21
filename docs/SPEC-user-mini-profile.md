# Frontend — mini perfil de usuario

Al tocar el nombre de una persona se abre una tarjeta flotante con su mini perfil, con la estética de la plataforma. El backend no se toca: `GET /api/users/profile/{id}/mini` (tpi-users) ya devuelve todo y lo puede leer cualquier rol con sesión, un alumno incluido.

## Qué muestra

Banner, avatar, nombre y apellido, usuario de GitHub (si lo vinculó), descripción y el botón "Ver perfil" hacia `/profile/public/{id}`. No muestra email, legajo, rol ni estado de la cuenta: la respuesta no los trae. No hay estado en línea, amigos en común ni mensaje directo.

## Piezas

| Pieza                      | Lugar                                   | Qué hace                                                                                                                                                               |
| -------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MiniProfile`              | `core/models/mini-profile.model.ts`     | Forma de la respuesta (camelCase; el interceptor convierte `snake_case`).                                                                                              |
| `MiniProfileService`       | `core/services/mini-profile.service.ts` | Pide la tarjeta y la guarda 5 minutos por cuenta. Los pedidos simultáneos comparten una sola llamada. Un pedido fallido se olvida y el próximo intento vuelve a pedir. |
| `UserMiniProfileComponent` | `shared/ui/user-mini-profile/`          | `app-user-mini-profile`: envuelve `generic-popover`, pide la tarjeta al abrirse y pinta los estados cargando, lista, no disponible (404) y error con reintento.        |
| `API.miniProfile(id)`      | `core/config/api.config.ts`             | Ruta del endpoint.                                                                                                                                                     |

El servicio vive en `core/services` y no en `features/profile` para que `shared/ui` no dependa de una feature.

## Cómo se usa

```html
<app-user-mini-profile [userId]="participant.userId" [name]="displayName">
  <span class="user-fullname">{{ displayName }}</span>
</app-user-mini-profile>
```

- El contenido proyectado es el disparador del popover, que es un `<button>`: tiene que ser solo visual, **sin botones ni enlaces adentro**.
- `name` es el nombre que ya muestra la pantalla; nombra el disparador y el panel para lectores de pantalla.
- Solo se envuelve cuando hay un `userId`. Sin él, se deja el texto como estaba.
- La tarjeta se pide al abrir, nunca antes: una tabla de 50 filas no hace 50 pedidos.
- La descripción se corta en 4 líneas con puntos suspensivos; el texto completo está en el perfil público. Así la tarjeta tiene una altura máxima conocida y el popover puede elegir de qué lado abrirse (el estado de carga reserva esa altura).

## Dónde está integrado

| Pantalla                                                 | Archivo                                     | Dato usado                                                                                      |
| -------------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Participantes de la cohorte                              | `courses/ui/cohort-participants-table`      | `participant.userId`                                                                            |
| Seguimiento de entregas                                  | `challenges/pages/submission-tracking-page` | `row.studentId`                                                                                 |
| Mensajes del canal de curso y de la conversación directa | `chat/ui/channel-message-item`              | `authorId` (nuevo campo opcional de `CourseChannelMessage`); no se ofrece en las líneas propias |

## Fuera de esta primera versión

| Lugar                  | Motivo                                                                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Padrón y whitelist     | Solo tienen email, no `userId`. Hace falta que tpi-users resuelva email a usuario, con control de permisos para no revelar quién tiene cuenta.                |
| Usuarios del admin     | El nombre ya es un `<a>` al perfil público; hay que decidir que el avatar sea el disparador y el enlace pase al botón del panel. Cambia lo que hace el click. |
| Ranking                | El nombre ya abre el detalle de la fila, y para un alumno las filas ajenas son anónimas.                                                                      |
| Asistencia manual      | La fila completa ya es clicable para seleccionar al alumno.                                                                                                   |
| Panel docente          | Tabla sin plantillas de celda.                                                                                                                                |
| Chat del panel lateral | No revisado.                                                                                                                                                  |

## Reglas

- Solo componentes `Generic*` del kit (`GenericPopover`, `GenericAvatar`, `GenericButton`, `GenericSpinner`) y `<a genericButton>` para el enlace. Sin `<button>` nativos.
- Signals, `input()` y `OnPush`; colores y tamaños con tokens (`--tpi-*`, `--space-*`, `--fs-*`).
- Textos en `userMiniProfile.*` de `es.json` y `en.json`.
- Un fallo de red no rompe la pantalla: el panel muestra el error y ofrece reintentar. La cuenta inexistente, desactivada o sin activar responde 404 igual, y se muestra "Esta persona ya no está disponible."
- Las URL de avatar y banner son firmadas y duran una hora; por eso la caché es de 5 minutos.

## Pruebas

- `mini-profile.service.spec.ts`: pide la ruta de esa cuenta, reutiliza la tarjeta fresca, una tarjeta por cuenta, vuelve a pedir cuando vence, y olvida un pedido fallido.
- `user-mini-profile.component.spec.ts`: nombra el disparador, no pide nada antes de abrir, muestra la tarjeta con el enlace a `/profile/public/{id}`, "no disponible" ante 404 y reintento ante otro error.
- `channel-message-item.component.spec.ts`: ofrece la tarjeta desde el nombre ajeno, no cuando falta `authorId` ni en la línea propia.
- Los specs de la tabla de participantes y de seguimiento siguen verdes.

## El perfil público para un alumno

`GET /api/users/profile/{id}` está cerrado a un STUDENT a propósito (CA2 de la historia #224): un alumno recibe `403`. Esa regla no cambia. Para que un alumno pueda abrir el perfil público de un compañero desde "Ver perfil", `PublicProfilePageComponent` se arma así:

- La base es el mini perfil (`MiniProfileService`), que puede leer cualquier rol: nombre, GitHub, avatar, banner y descripción.
- Para staff se pide además `GET /profile/{id}`, que completa email, legajo, estado y rol. A un alumno ni se le pide, así no hay un `403` ni un toast de error.
- Sin email la página ya muestra la vista pública: sin tarjetas de datos de cuenta y con el aviso de "perfil público".
- El directorio de usuarios del admin tampoco se le pide a un alumno, y su ruta de migas empieza en el propio perfil, porque `/admin/users` le está cerrado.
- Una cuenta que no existe, está desactivada o sin activar responde `404` en el mini perfil y la página muestra "No encontramos este perfil."

Pruebas en `public-profile-page.component.spec.ts`: un alumno ve el perfil armado con el mini perfil, no se piden el perfil de staff ni el directorio, las migas no incluyen "Usuarios" y la cuenta inexistente muestra el aviso; el staff sigue pidiendo el perfil completo y el directorio.
