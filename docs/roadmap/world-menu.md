# Menú del mapa

## Alcance

El botón **Menú** del archipiélago y de las etapas abre el mismo modal. La tecla ESC lo abre cuando no existe otra interacción prioritaria y lo cierra desde cualquier control. El menú conserva las dimensiones entre secciones y no cambia la ruta. **Cerrar** es el único cierre visible; **Guardar** aparece junto a él al editar el perfil.

Las cinco entradas del lateral son **Opciones**, **Bienestar**, **Ranking**, **Perfil** y **Equipamiento**. El área principal tiene una superficie más oscura que la cabecera y el lateral. El botón Menú de las etapas usa el mismo tamaño del kit que Mundos.

## Opciones unificadas

Una sola pantalla contiene:

- Sonido: música y efectos independientes, de 0 a 100; valores iniciales de 30 % y 50 %.
- Cámara: selector compacto de primera persona, tercera persona y libre.
- Efectos visuales: interruptor independiente del volumen de efectos de sonido.

Los cambios se aplican inmediatamente. WorldAudioPreferences persiste los volúmenes en el navegador y conserva el funcionamiento en memoria si el almacenamiento falla. Cámara y efectos mantienen la integración con ThemeService. En el archipiélago se aclara que estas dos preferencias corresponden al interior de las etapas.

Los deslizadores nativos son el reemplazo temporal registrado en **ui-kit#286**, hasta disponer de GenericSlider. El resto de controles procede de @2026-p4-fe/ui. La música, sus transiciones y los efectos se documentan en [audio del mapa](./stage-audio.md).

## Bienestar

MenuWellbeingComponent consulta WellbeingService con el curso activo. Usa cuatro pestañas: **Puntaje general**, **Evolución**, **Pilares** y **Mejora**.

- Puntaje general muestra la puntuación real, escala y distancia al siguiente estado, junto con la mascota 3D equipada.
- Evolución muestra el historial recibido de los últimos siete días, sin completar días con datos inventados.
- Pilares presenta las cuatro métricas con su peso y contribución en una cuadrícula compacta.
- Mejora muestra una recomendación completa por página, con el paginador abajo y sus números estables.

Se reutilizan WellbeingHeroComponent y WellbeingTrendComponent en modo compacto. La página completa mantiene su presentación. Los estados sin puntuación, historial o recomendaciones se explican como ausencia de datos. Al cambiar de curso se reinician pestaña y página.

La mascota se carga mediante AvatarModularService.buildPetPreview. MenuPetPreviewComponent centra la mascota sin órbita alrededor de un personaje invisible y libera el renderizador, observadores y bucle al dejar de mostrarla. Si no hay mascota o WebGL no está disponible se muestra el estado correspondiente.

## Ranking real del curso

MenuRankingComponent utiliza RankingDataPort y RANKING_PROVIDERS, igual que la página completa. Solo selecciona ranking independiente para roadmaps privados con progressScope ROADMAP mediante rankingRoadmapSelection; los demás consultan el ranking del curso. No aplica automáticamente el grupo del mapa: la referencia /ranking/:courseId sin parámetro group corresponde a todo el curso.

El podio se ubica arriba: primero en el centro, segundo a la izquierda y tercero a la derecha, con orden semántico 1–2–3. RankingOwnCharacterComponent representa el personaje propio a 216 px; los demás usan GenericAvatar, porque la respuesta no proporciona su configuración 3D.

Debajo, GenericTable presenta los diez primeros alumnos y la fila propia si queda fuera de ellos. Las filas empatadas no se fusionan ni se descartan: el orden de la lista determina sus puestos consecutivos, igual que la página completa. Los alias de los demás estudiantes se generan con anonymousAlias usando curso, puesto e idioma. No son alumnos de muestra ni nombres adicionales consultados al backend.

La tabla muestra puesto, estudiante, nivel, XP, insignias, percentil y estado; añade puntaje cuando ese es el orden configurado. Las métricas provienen de la respuesta. Percentil y zonas se derivan de totalEnrolled con la regla de la página completa. Los valores ausentes se muestran como —. «Vos» y los desempates se presentan como etiquetas, permitiendo saltos de línea en textos largos.

Los anchos de columnas suman 100 %, con tipografía y padding compactos. La tabla ocupa la altura restante del panel; el scroll vertical pertenece al kit y stickyHeader mantiene visibles los títulos. El podio queda fuera del scroll. La reducción de ancho no oculta métricas.

## Perfil y personalización

Nombre, vidas y monedas se muestran con datos de la sesión y de la cuenta del curso. Nivel, curva y progreso XP se reciben del mapa; el nivel aparece en el centro de un indicador circular accesible. Los valores desconocidos permanecen desconocidos, sin reemplazarlos por cero.

HarborAvatarHudComponent se comparte entre el menú y el muelle. Permite las mismas categorías: **Cabeza**, **Cuerpo**, **Espalda**, **Manos** y **Mascota**, con sus subcategorías y opciones completas. Categorías y opciones utilizan texto, sin emojis ni iconos decorativos. Las paletas hexadecimales incorporan un círculo arcoíris con GenericInput de tipo color; las variantes discretas mantienen su selección cerrada.

El personaje ocupa la columna izquierda y los selectores la derecha. La pose es Idle_A. Se rota arrastrando o con las flechas izquierda y derecha; la orientación se conserva al cambiar cosméticos. El encuadre usa exclusivamente AvatarBuild.body: una mascota voladora no altera el tamaño ni el centro del personaje. Se conservan cabeza y pies dentro del canvas.

La edición usa un borrador. El avatar local se muestra inmediatamente mientras se carga el valor remoto; los cambios hechos durante esa carga se conservan. El estado de carga se anuncia en la región `role="status"` del pie, sin marcar como ocupado el editor interactivo. **Guardar**, en el pie junto a Cerrar, se habilita con cambios y utiliza AvatarModularService.save/flush. avatarChanged actualiza el personaje del mundo conservando posición y cámara; las construcciones terminadas después de abandonar la etapa se descartan. El servicio distingue un fallo de persistencia remota de la configuración aplicada localmente.

Las secciones se instancian al visitarlas y se conservan mientras permanece su contenedor, para no perder borradores al alternar. El preview 3D del perfil solo se monta cuando Perfil está activo.

## Equipamiento

MenuEquipmentComponent consulta CourseAccountingService para el curso activo y reutiliza EconomyInventoryComponent con menuLayout. La carga de inscripciones del curso se representa como carga/error del panel, con reintento si falla, en vez de dejar un área vacía mientras Accounting aún no puede consultar el curso. Si las inscripciones cargan correctamente pero no incluyen el curso activo, muestra el estado traducido `worldMenu.noCourse` en vez de un panel vacío. Los errores de inscripción se exponen separados de los errores de cuenta/inventario para que Accounting registre cada fallo una sola vez. No utiliza el antiguo inventario visual del roadmap para reconstruir la maleta.

La maleta 3D, contador y metadatos se muestran a la izquierda; las ranuras de **Prácticos**, **Teóricos** y **Solo ejercicios**, a la derecha. InventorySuitcaseComponent recibe horizontal y consulta el ancho de su contenedor para apilarse en paneles estrechos. La tarjeta exterior se elimina en el menú; la página completa conserva su diseño.

Debajo aparece **Ítems disponibles**, como franja sin tarjeta ni fondo propio. El título y los márgenes son compactos, los ítems no llevan la ampliación de la página completa y cada columna deja espacio suficiente entre sus bordes. El contenido se comparte mediante ngTemplateOutlet; el menú omite la barra de filtros completa.

Se muestran las instancias reales de Accounting y las preferencias de ranuras del curso. Se conservan selección, popup, equipar/quitar y arrastrar. Las modificaciones utilizan replaceMyEquipment: solo se aplica la selección aceptada por el servidor; una respuesta de un curso anterior no se aplica al nuevo. En error se recargan los ítems y se mantiene una vía de reintento. El uso dentro de desafíos continúa siendo automático según las reglas existentes.

## Integración y recursos

WorldSettingsComponent recibe open, courseId, roadmapId, groupId, xpTotal, level, camera, effects y overview. Emite cameraChange, effectsChange y avatarChanged. No introduce endpoints propios, cambios de backend ni datos de demostración. Los textos nuevos existen en español, inglés y portugués.

El [índice flotante de nodos](./floating-node-menu.md) forma parte de la misma entrega y conserva las reglas de acceso de los nodos.

## Verificación y mantenimiento

La matriz y los comandos reproducibles están en [validación de la entrega](./world-menu-validation.md). No ejecutar ng build localmente; usar las pruebas unitarias y npm run verify.

La comprobación del bundle servido no equivale a una auditoría visual autenticada. Durante una recompilación Angular puede devolver el bundle anterior con HTTP 200. En el entorno Docker de desarrollo se observó CSS obsoleto pese al bind mount actualizado; cuando ocurra, ejecutar ng cache clean dentro del frontend, reiniciarlo y esperar a que termine. Verificar los estilos efectivos del bundle antes de pedir una recarga.

## Review maintenance

Both ranking views use coursePlacement and standingOf from the ranking domain for consecutive-place percentile zones and state classification. The compact view keeps unknown source metrics absent. World3dService methods are called directly; test doubles implement the same required methods. The unused hexWorld.readSummary dictionary entry has been removed from all three locales.

## Regression handling after review

HUD buttons may keep keyboard focus without disabling WASD or arrows. Editable fields and dialogs still own their keys, and World3dService retains the overlay lock before each asynchronous controller creation, including unit reloads. The profile keeps a locally edited draft when the persisted baseline arrives late. Compact node navigation uses the same RowAction target as the detail modal and omits navigation when no action exists.

The full ranking and menu use consecutiveCourseRows for stable course positions and source indices before limiting the menu to ten entries. Original row indices preserve metrics across backend ties. A missing own identity can only match one anonymous original position; ambiguous ties keep all anonymous entries and add the own row separately with no inferred percentile or promotion state. The menu intentionally ranks the whole course, so the unused group input and bindings were removed. The obsolete reading summary computed was removed with its already deleted dictionary key.

Ranking, wellbeing and equipment load failures use the shared ErrorStateComponent with alert semantics and resource-specific retry actions.

## Profile feedback and custom-color entry points

MenuProfileComponent exposes a dedicated profileStatus TemplateRef. WorldSettingsComponent renders that live region in its footer while the profile is active, next to the existing Save/Close actions; the standalone profile reuses the same feedback with its own Save action. Avatar persistence feedback and balance loading/error feedback are independent, so a save confirmation cannot hide the balance retry. The host does not render a second Save button.

Editable color palettes always expose the rainbow picker, including configurations starting with a named preset. The native input receives the matching swatch hex or the first available swatch as its initial value; selecting an arbitrary hex follows the existing shared harbor/menu output pipeline. Palette capability is explicit: guitar A/B are baked model texture variants and set customColor=false, since the renderer and sanitizer do not accept arbitrary RGB for that field. Visibility no longer depends on the current value starting with a hash.

## Student-only panels and native HUD activation

The section list is reactive: staff-only sessions see Options, Ranking and Profile. Wellbeing uses the same student-session predicate as HexWorldPageComponent (matching the full page student guard). Equipment uses PermissionsService.can('viewOwnInventory'), which is role-bound to STUDENT because the current Accounting `/me/items` contract authorizes by that role. A ready capability snapshot must not hide the panel when it omits `accounting.inventory.read`; staff stay blocked even if their snapshot contains that code. The same capability also controls access to the student's own inventory in the course marketplace, so this role-bound behavior applies there intentionally. If the backend later exposes the inventory permission consistently through capabilities, this mapping should be revisited with that API contract. Unavailable panels cannot be selected or instantiated through the menu. If the session role changes and disallows an already visited panel, it is removed and the active section returns to Options. No new capability, endpoint or route guard is introduced.

CharacterController leaves Space untouched when a button, button role, link or summary owns focus, preserving native activation. WASD and arrows still work after a HUD click; editable fields and open dialogs continue owning their keys.
