# Frontend — correo secundario y entrar con Google

Spec para el agente que implementa el frontend. El backend no se toca. La fuente de comportamiento es `docs/SPEC-secondary-email-and-google.md` en `tpi-users`, rama `feature/secondary-email-and-google`.

## Cómo trabajar

- Rama nueva desde `develop` de `2026-PIV-TPI-FE`. Nombre `feature/` en inglés, kebab-case.
- No traer pantallas de otra rama donde esto ya se haya empezado. Leer el perfil y el login que haya en esa `develop` y seguirlos.
- Si esta spec contradice `AGENTS.md` o `CLAUDE.md`, mandan esos archivos.
- Antes de crear o modificar cualquier template, estilo de componente o componente de presentación, leer y seguir `docs/design/SKILL.md` (obligatorio según `AGENTS.md`). Incluye las reglas de accesibilidad WCAG 2.2 AA: teclado, lector de pantalla, contraste, sin depender solo del color.
- Código, nombres de archivo, tests y commits en inglés.
- **Textos de pantalla por i18n.** Ningún texto va escrito a mano en el template ni en el código. En templates se usa el pipe `t` y en código `I18nPort`, ambos de `core/i18n`. Las claves van en `src/assets/i18n/es.json` y `src/assets/i18n/en.json`, en inglés, camelCase y anidadas por dominio. Cada clave tiene que existir en los dos archivos (`dictionaries.spec.ts` lo verifica). Los textos en español de esta spec son el valor de `es.json`. Los specs de componentes que usan `t` o `I18nPort` proveen `provideFakeI18n()`.
- Cada caso de la sección Pruebas tiene un spec al lado del archivo. No hace falta una herramienta de cobertura nueva. `npm run lint:all` tiene que pasar.

## Reglas de la vista

El perfil ya muestra cards dentro de su grilla. No inventar otra grilla ni forzar dos columnas. Las cards nuevas entran en el mismo lugar y del mismo modo que las que ya están.

Cada card es un componente propio, en `features/profile/ui/`, y la página de perfil solo lo consume. El componente de UI no llama al backend. Recibe datos por `input()` y avisa con `output()`. `ChangeDetectionStrategy.OnPush`. Signals. Sin `BehaviorSubject` para estado de pantalla.

La página, o el servicio de data-access, hace el HTTP. Las mutaciones usan el cliente HTTP que ya usa el módulo. El interceptor de casos ya pasa el body a snake_case y la respuesta a camelCase. No saltarlo en estas rutas.

Botones, cards, badges, inputs, modales, spinner y títulos salen de `@2026-p4-fe/ui`. No crear esos controles de nuevo. Una confirmación es un `GenericModal` con dos botones. Una pantalla que no pudo cargar usa `GenericEmptyState`, no un cartel inventado. El CSS propio usa variables `--tpi-*` en el archivo del componente. Sin Tailwind y sin clases globales nuevas.

Los errores de una acción van por `ToastService` (`error`). No dejarlos en un callout ni en un alert de la card. Un 429 incluye los segundos para reintentar, los de `retryAfterSeconds`. La validación de un campo vacío sigue en el input, antes de llamar al backend. Confirmar o avisar que una acción va a pisar a la otra es un modal, no un toast. Un resultado esperado que no es un error HTTP, como «no hay correo alternativo» o «ese correo ya está verificado», queda escrito en la pantalla.

El interceptor de auth ya muestra un toast con el texto del backend para cualquier `type` que no esté en `INLINE_HANDLED`. Los `type` de la tabla de esta spec, salvo `pending-account`, se agregan a esa lista, y también a la unión `ErrorTypeSlug` de `core/models/problem-details.model.ts`. El toast lo arma la pantalla, con el título de la tabla. `pending-account` no se agrega y no se convierte en toast: el interceptor ya manda a `/account-pending`.

`code_required` no es el final de la acción. No recarga el perfil y no muestra toast de éxito. El perfil se vuelve a leer, con toast de éxito, solo cuando el confirm guardó el cambio, o cuando una baja o un reenvío terminó bien.

## Qué tiene que verse

Dos cards en el perfil:

- Entrar con Google
- Correo secundario

Se puede tener solo una, las dos, o ninguna. Quitar una no cambia la otra. Si las dos muestran correo, es el mismo.

### Card Entrar con Google

Sin vínculo: botón **Vincular Google**.

Al vincular, el componente de UI pide la credencial de Google. El client id sale de `environment.googleClientId`, que se agrega en `environment.ts` y en `environment.production.ts`. No hardcodearlo. El script de Google (`https://accounts.google.com/gsi/client`) se carga de forma perezosa desde el componente del botón, no desde `index.html`.

La página lee el `email` de la credencial solo para decidir el aviso. Quien verifica el token es el backend. Si hay un secundario y es distinto de ese email, un modal avisa que ese respaldo se reemplaza. Cancelar no llama al backend. Aceptar cierra el modal y la página envía la credencial con `acceptReplacement` en true; el interceptor lo manda como `accept_replacement`. Si el secundario está vacío o ya es ese email, no se abre el aviso y la credencial sale sin ese flag. Si el backend responde `replacement-required`, se abre el mismo modal. No es un toast.

Cuando el backend responde `code_required`, el vínculo todavía no existe. En la misma card, **Vincular Google** se reemplaza por una frase de que el código llegó al correo institucional, un input de 6 dígitos, **Confirmar** y **Cancelar**. Confirmar manda solo el código al confirm. Cancelar vuelve a mostrar **Vincular Google** y no llama al confirm. Si antes estaba abierto el aviso de reemplazo, ese modal ya está cerrado.

Código correcto: se vuelve a leer el perfil y un toast de éxito dice que Google quedó vinculado. Ahí las dos cards muestran ese correo. En la del secundario dice que viene de la cuenta de Google.

- Si no había secundario, o ya era ese Gmail, el código correcto deja ese correo en las dos cards.
- Si había otro secundario y se aceptó el reemplazo, el código correcto deja el Gmail en las dos cards.

Vinculada: muestra el correo y **Desvincular**. Desvincular abre su propio modal de confirmación. Aceptar deja esta card sin vínculo y no toca la otra. Cancelar no llama al backend. Si el DELETE responde `google-not-linked`, el toast es «Google no está vinculado». No usa el texto del ingreso.

### Card Correo secundario

Sin correo: **Agregar correo**. Con correo: la dirección, el estado, **Reemplazar** y **Quitar**. Los dos abren el mismo modal y primero piden el correo. El aviso de desvincular Google no se abre antes de conocer ese correo.

Al enviarlo, con Google todavía vinculado:

- Si el correo escrito es distinto de `googleEmail`, no se llama al backend todavía. Se abre un aviso, distinto del modal de **Desvincular**, de que ese correo va a desvincular Google. Cancelar cierra el aviso y no llama al backend. Aceptar lo cierra y la página envía ese correo con `acceptGoogleUnlink` en true; el interceptor lo manda como `accept_google_unlink`. Si el backend responde `google-unlink-required`, se abre ese mismo aviso. No es un toast. Esto vale también con la card vacía: quitar el secundario deja Google vinculado, y agregar después otro correo lo desvincula.
- Si el correo escrito es `googleEmail`, no se muestra ese aviso.

Después de esa decisión, el modal depende de `result`:

- `code_required`: en el mismo modal aparece el campo del código que llegó al institucional. Al confirmar, el modal se cierra y se vuelve a leer el perfil. Si el correo no es el `googleEmail` vinculado, queda pendiente: badge pendiente, **Reenviar verificación**, y el toast de éxito no dice que el buzón ya está verificado. Si es ese `googleEmail`, queda verificado y no hay paso de reenviar.
- `unchanged`: no aparece el código. El modal dice que ese correo ya está verificado y que no se envió ningún mensaje. No llama al confirm. No muestra el aviso de desvincular.
- `verification_resent`: no aparece el código. El modal se cierra, la card sigue pendiente y un toast dice que se reenvió la verificación.

- Sin verificar: badge pendiente y **Reenviar verificación**.
- Verificado: badge verificado, y un texto de que en el inicio de sesión se puede pedir ahí el código y el restablecimiento si no entra al institucional. Si el correo es el de Google, lo dice y no ofrece reenviar.

Cargar un correo no completa la card de Google, aunque sea un Gmail.

- **Quitar**, con Google vinculado: modal de confirmación. Al terminar, esta card queda vacía y la de Google sigue vinculada.
- Al confirmar el código de un correo distinto de `googleEmail`, con la desvinculación aceptada, Google queda sin vínculo y el correo nuevo queda pendiente en esta card.

No hay interruptor para elegir el buzón.

### Inicio de sesión

**Continuar con Google** está siempre, en un componente aparte consumido por la página de login. No va armado dentro del formulario de contraseña.

- Si el Google está vinculado y el navegador es un dispositivo de confianza de la cuenta, entra y sigue el mismo camino que un código de acceso correcto.
- Si el Google está vinculado y el navegador no es de confianza, guarda el desafío en `LoginFlowState` y abre la pantalla del código, igual que después de la contraseña.
- Si no está vinculado, un toast dice que entre con el correo institucional y lo vincule desde el perfil. No se crea una cuenta.
- Un credential inválido, Google no disponible, o `google-email-unusable` también es un toast. En ese último caso no entra y no abre la pantalla del código.
- `pending-account` no es un toast de esta pantalla. Termina en `/account-pending`, igual que el login con contraseña. No entra a la cuenta.

**Decisión de producto.** Antes, entrar con Google no pedía segundo factor (pregunta abierta 1 de `docs/SPEC-totp-second-factor.md` en tpi-users). Se cambia el 2026-11-02 porque entrar con Google en un navegador sin dispositivo de confianza era más fácil que entrar con contraseña, incluso con la app de autenticación activa, y la plataforma no puede saber si esa cuenta de Google tiene verificación propia. La regla nueva es que Google nunca pide menos que la contraseña: un dispositivo de confianza entra sin código y cualquier otro lo pide. Se descartó dejarlo como estaba (sigue la diferencia con la contraseña) y pedir el código siempre (molesta en un dispositivo de confianza, donde la contraseña tampoco lo pide). La aprobación de este PR y de tpi-users#246 es la confirmación del equipo: sin ella no se mergea.

**Despliegue.** Este cambio y tpi-users#246 salen en el mismo release, en este orden: primero el front y después el back. El front nuevo entiende las dos respuestas de `/auth/google` (sesión o desafío), así que con el back anterior sigue entrando como hoy. El back nuevo responde un desafío, que un front anterior no sabe leer y tomaría por una sesión: el back no puede salir antes que el front.

### Código de acceso

En esta pantalla todavía no hay sesión. No llama al perfil.

La dirección enmascarada, el canal y si se pueden pedir los otros envíos salen de la respuesta de login, en camelCase: `maskedEmail`, `channel` y `alternateAvailable`. Hoy `verify-2fa-page` calcula la máscara con una función local `maskEmail(...)` sobre el email tipeado, y `LoginFlowState.PendingChallenge` solo guarda `challengeId`, `email` y `returnUrl`. Por eso:

- `PendingChallenge` suma `maskedEmail`, `channel` y `alternateAvailable`, que el login guarda al recibir la respuesta.
- Se borra la función local `maskEmail`. La máscara que se muestra es siempre la que mandó el backend.
- Cada respuesta del alternate actualiza `maskedEmail` y `channel` en `LoginFlowState`.
- Cada envío nuevo reinicia el contador de 5 minutos de la pantalla, porque el código nuevo tiene vencimiento nuevo.

Si `alternateAvailable` es true, se ven **Enviar al secundario** y **Enviar al institucional**.

- **Enviar al secundario** manda el canal `SECONDARY`. Pedirla de nuevo vuelve a mandar `SECONDARY`.
- **Enviar al institucional** manda `INSTITUTIONAL`.

Cada respuesta trae su `maskedEmail` y su `channel`. La pantalla pasa a mostrar esos, y no deja la máscara anterior.

Si `alternateAvailable` es false, esos pedidos no se muestran.

`secondary-not-verified` muestra el toast de esa fila y deja la máscara como estaba.

Entrar con Google abre esta pantalla cuando el navegador no es un dispositivo de confianza de la cuenta, con los mismos datos del desafío que la contraseña: `maskedEmail`, `channel`, `alternateAvailable`, `secondFactor` y `rememberDeviceAllowed`. `email` queda vacío, porque no se tipeó nada.

### Restablecer contraseña

La pantalla es `forgot-password-page` (solo para invitados). No tiene sesión y no llama al perfil. No puede saber de antemano si hay un secundario verificado.

Sigue pidiendo el correo institucional. El envío que ya existe manda el enlace al institucional. Además se ve **Enviar al secundario**, aunque no se sepa si ese correo existe.

Si la persona pide el envío al secundario:

- `sent: true`: la pantalla muestra la dirección enmascarada
- `sent: false`: la pantalla dice que la cuenta no tiene un correo alternativo verificado y que hay que comunicarse con el soporte

Eso no es un toast: las dos respuestas son válidas. Un fallo HTTP sí es un toast.

Escribir el correo personal no es lo que busca la cuenta. El campo sigue siendo el institucional.

### Enlace del correo nuevo

El mail abre `/secondary-email` con el token. Esa ruta es pública y no se renombra: el backend arma ese enlace.

Se registra en `features/auth/auth.routes.ts` junto a `activate` y `reset`, **sin ningún guard** (ni `guestGuard` ni `authGuard`). Un guard redirige sin el query string y se pierde el token. Además, quien abre el enlace normalmente tiene la sesión abierta, así que `guestGuard` lo mandaría al dashboard.

Sigue el patrón de `activate-page`. Abrir la ruta no confirma el token: un clic de la persona llama al confirm. Nunca se confirma desde `ngOnInit`, porque los escáneres de correo pre-visitan los enlaces y gastarían el token. El éxito y el error quedan escritos en la página. Un error HTTP no es un toast.

Un token inválido, vencido o ya usado es el `type` `invalid-link`, el mismo de la activación. Ya está en `INLINE_HANDLED`: no se agrega de nuevo y no se convierte en toast. El texto de la página es el de la activación: el enlace es inválido o ya venció.

## Datos

El perfil lee, en camelCase, `secondaryEmail`, `secondaryEmailVerified`, `googleLinked` y `googleEmail`. No leer ni mandar una preferencia de buzón. No mostrar el `sub`.

El servicio de perfil y el de auth ganan los métodos de estas rutas, al lado de los que ya tienen. La UI no arma las URLs.

El alta de secundario distingue `code_required`, `unchanged` y `verification_resent`. El vínculo de Google distingue `code_required` del confirm. El código de acceso lee `maskedEmail`, `channel` y `alternateAvailable`. El restablecimiento al secundario lee `sent` y, si vino, `maskedEmail`.

Mientras una acción está en curso, sus botones quedan deshabilitados.

## Textos de error

El toast usa un título corto, que sale de una clave i18n. El detalle sale del `type`, no del texto crudo del backend. Estos `type` van en `INLINE_HANDLED` y en `ErrorTypeSlug`, menos `pending-account`.

| `type`                             | Título (valor de `es.json`)                                                                              |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `replacement-required`             | No se muestra: abre el aviso de que el Gmail reemplaza al secundario                                     |
| `google-unlink-required`           | No se muestra: abre el aviso de que el correo nuevo desvincula Google. No es el modal de **Desvincular** |
| `google-already-linked`            | Google ya está vinculado                                                                                 |
| `google-subject-taken`             | Esa cuenta de Google ya está usada                                                                       |
| `secondary-email-taken`            | Ese correo ya está usado                                                                                 |
| `institutional-email`              | Tiene que ser un correo personal                                                                         |
| `invalid-google-credential`        | No pudimos validar Google                                                                                |
| `google-not-linked` en el ingreso  | Entrá con tu correo institucional y vinculá Google desde el perfil                                       |
| `google-not-linked` al desvincular | Google no está vinculado                                                                                 |
| `secondary-not-verified`           | No hay un correo secundario verificado                                                                   |
| `secondary-already-verified`       | Ese correo ya está verificado                                                                            |
| `secondary-not-found`              | No hay un correo secundario                                                                              |
| `pending-mismatch`                 | El correo no coincide con el que pediste                                                                 |
| `google-email-unusable`            | Google informó un correo que no se puede usar                                                            |
| `google-unavailable`               | Entrar con Google no está disponible                                                                     |
| `invalid-code`                     | El código no es válido                                                                                   |
| `pending-account`                  | No se muestra. El interceptor ya abre `/account-pending`                                                 |
| `too-many-attempts`                | Esperá unos segundos y volvé a intentar. El toast incluye `retryAfterSeconds`                            |

Un `type` desconocido usa un toast genérico: «No pudimos completar la acción».

## Pruebas

Specs junto al archivo. Componentes con `TestBed` y `setInput`. Un servicio sin estado de Angular se prueba sin `TestBed` si el módulo ya prueba así a sus servicios. Cada toast se afirma por el método de `ToastService`, con un spy. Los componentes con textos proveen `provideFakeI18n()`.

Card de Google:

- sin vínculo muestra **Vincular Google** y no muestra un correo
- vinculada muestra el correo y **Desvincular**
- desvincular abre su modal y cancelar no emite
- aceptar desvincular emite y no toca datos del secundario
- si el secundario ya es el email de la credencial, no se abre el aviso de reemplazo
- si el padre informa que hay que aceptar un reemplazo, ese modal se abre y cancelar no emite la credencial
- si el padre informa `code_required`, desaparece **Vincular Google** y se ven el input, **Confirmar** y **Cancelar**
- cancelar ese paso no emite el código y vuelve a mostrar **Vincular Google**
- confirmar emite el código

Card de secundario:

- vacía abre el modal de alta
- el modal pide el correo y, si el padre informa `code_required`, el código
- si el padre informa `unchanged`, no muestra el código y escribe que ya está verificado
- si el padre informa `verification_resent`, no muestra el código
- pendiente muestra el correo, el badge y **Reenviar verificación**
- verificado muestra el aviso del código y del restablecimiento
- si el correo es el de Google, lo dice y no ofrece reenviar verificación
- quitar con Google vinculado pide confirmación, emite solo la baja del secundario y no emite desvincular Google
- el aviso de desvincular no se abre antes de enviar el correo
- con Google vinculado, enviar un correo distinto de `googleEmail` abre ese aviso y cancelar no emite el alta. Vale con la card vacía y con **Reemplazar**
- ese aviso no es el modal de **Desvincular**
- aceptar ese aviso emite el correo con la desvinculación aceptada
- cargar el mismo `googleEmail`, con el secundario vacío, no abre el aviso de desvincular
- el confirm de un correo que no es el de Google deja la card pendiente, con **Reenviar verificación**
- el confirm del mismo `googleEmail` la deja verificada y sin **Reenviar verificación**
- volver a enviar el correo ya verificado no abre ese aviso ni el campo del código
- un error de acción no se renderiza dentro de la card: lo muestra el padre con un toast
- los botones se deshabilitan mientras `busy` es true

Página de perfil:

- renderiza las dos cards como componentes hijos
- un alta de secundario no marca Google como vinculado
- `code_required`, en Google o en el secundario, no recarga el perfil ni muestra toast de éxito
- `unchanged` no llama al confirm
- `verification_resent` no muestra el campo del código y avisa con un toast de éxito
- el confirm correcto de Google sin secundario deja el mismo correo en las dos cards y muestra toast de éxito
- el confirm de un secundario que no es el Gmail vinculado deja la card pendiente y el toast no dice que ya está verificado
- el confirm del mismo `googleEmail` lo deja verificado
- quitar el secundario deja Google vinculado
- desvincular Google deja el secundario
- `replacement-required` abre el aviso de reemplazo y no muestra toast
- `google-unlink-required` abre el aviso de que el correo nuevo desvincula Google, no el modal de **Desvincular**, y no muestra toast
- `google-not-linked` al desvincular muestra «Google no está vinculado»
- un 409 de correo usado muestra el toast de esa fila
- un 429 muestra el toast con los segundos
- un éxito que ya guardó el cambio vuelve a cargar el perfil y muestra un toast de éxito
- estos `type` están en `INLINE_HANDLED`, así el interceptor no agrega otro toast

Login:

- **Continuar con Google** se ve junto al formulario, en su componente
- un Google vinculado en un dispositivo de confianza navega igual que el código correcto
- un Google vinculado en un dispositivo que no es de confianza guarda el desafío y abre la pantalla del código; con una app de autenticación guarda `secondFactor` `TOTP`
- un Google que falla no deja un desafío pendiente
- `google-not-linked` muestra el toast de entrar con el institucional y no navega adentro
- `invalid-google-credential` y `google-unavailable` muestran su toast
- `google-email-unusable` muestra su toast, no navega adentro y no abre la pantalla del código
- `pending-account` termina en `/account-pending` y esta página no muestra toast

Código de acceso:

- no llama al perfil
- el login guarda `maskedEmail`, `channel` y `alternateAvailable` en `LoginFlowState`, y la pantalla muestra esa máscara, no una calculada con el email tipeado
- con `alternateAvailable` true se ven los dos pedidos, y cada uno manda su canal
- la respuesta de cada pedido reemplaza la máscara y el canal que se muestran
- cada envío nuevo reinicia el contador de 5 minutos
- pedir de nuevo el secundario vuelve a mandar `SECONDARY`
- con `alternateAvailable` false no se ven los pedidos
- `secondary-not-verified` muestra toast y no cambia la máscara

Restablecer contraseña (`forgot-password-page`):

- no llama al perfil
- el campo sigue siendo el institucional y el envío principal sigue yendo al institucional
- **Enviar al secundario** se ve aunque no se conozca si hay alternativo
- `sent: true` muestra la dirección enmascarada en la pantalla
- `sent: false` muestra el texto de soporte en la pantalla, sin toast de error
- un fallo HTTP muestra toast

Enlace público:

- la ruta `/secondary-email` está registrada sin guard
- abrir `/secondary-email` no llama al confirm
- un clic confirma el token de la query
- el éxito queda escrito en la página, como la activación
- un token inválido, vencido o ya usado queda escrito en la página, sin toast, y el `type` es `invalid-link`

Diccionarios:

- toda clave nueva existe en `es.json` y en `en.json`
