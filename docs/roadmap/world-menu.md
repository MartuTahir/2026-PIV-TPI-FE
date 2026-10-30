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

La edición usa un borrador. El avatar local se muestra inmediatamente mientras se carga el valor remoto; los cambios hechos durante esa carga se conservan. `save()` actualiza de inmediato el modelo que entrega `read()` e invalida la respuesta de una carga anterior, por lo que la carga tardía no reemplaza una elección recién guardada. Las pruebas cubren tanto editar como guardar antes de resolver la carga. El estado de carga se anuncia en la región `role="status"` del pie, sin marcar como ocupado el editor interactivo. **Guardar**, en el pie junto a Cerrar, se habilita con cambios y utiliza AvatarModularService.save/flush. avatarChanged actualiza el personaje del mundo conservando posición y cámara; las construcciones terminadas después de abandonar la etapa se descartan. El servicio distingue un fallo de persistencia remota de la configuración aplicada localmente.

Las secciones se instancian al visitarlas y se conservan mientras permanece su contenedor, para no perder borradores al alternar. El preview 3D del perfil solo se monta cuando Perfil está activo.

## Equipamiento

MenuEquipmentComponent consulta CourseAccountingService para el curso activo y reutiliza EconomyInventoryComponent con menuLayout. La carga de inscripciones se representa como carga/error del panel, con reintento si falla, en vez de dejar un área vacía mientras Accounting aún no puede consultar el curso. Si las inscripciones cargan correctamente pero no incluyen el curso activo, muestra el mensaje traducido `worldMenu.notEnrolled`. Los errores de inscripción se exponen separados de los errores de cuenta/inventario para que Accounting registre cada fallo una sola vez. El recurso de inscripciones es compartido por CourseAccountingService: recargarlo o esperar su resolución afecta a todas las referencias de curso. No utiliza el antiguo inventario visual del roadmap para reconstruir la maleta.

La maleta 3D, contador y metadatos se muestran a la izquierda; las ranuras de **Prácticos**, **Teóricos** y **Solo ejercicios**, a la derecha. InventorySuitcaseComponent recibe horizontal y consulta el ancho de su contenedor para apilarse en paneles estrechos. La tarjeta exterior se elimina en el menú; la página completa conserva su diseño.

Debajo aparece **Ítems disponibles**, como franja sin tarjeta ni fondo propio. El título y los márgenes son compactos, los ítems no llevan la ampliación de la página completa y cada columna deja espacio suficiente entre sus bordes. El contenido se comparte mediante ngTemplateOutlet; el menú omite la barra de filtros completa.

Se muestran las instancias reales de Accounting y las preferencias de ranuras del curso. Se conservan selección, popup, equipar/quitar y arrastrar. Las modificaciones utilizan replaceMyEquipment: solo se aplica la selección aceptada por el servidor; una respuesta de un curso anterior no se aplica al nuevo. En error se recargan los ítems y se mantiene una vía de reintento. El uso dentro de desafíos continúa siendo automático según las reglas existentes.

## Integración y recursos

WorldSettingsComponent recibe open, courseId, roadmapId, groupId, xpTotal, level, camera, effects y overview. Emite cameraChange, effectsChange y avatarChanged. No introduce endpoints propios, cambios de backend ni datos de demostración. Los textos nuevos existen en español, inglés y portugués.

El [índice flotante de nodos](./floating-node-menu.md) forma parte de la misma entrega y conserva las reglas de acceso de los nodos.

## Verificación y mantenimiento

La matriz y los comandos reproducibles están en [validación de la entrega](./world-menu-validation.md). No ejecutar ng build localmente; usar las pruebas unitarias y npm run verify.

La comprobación del bundle servido no equivale a una auditoría visual autenticada. Durante una recompilación Angular puede devolver el bundle anterior con HTTP 200. En el entorno Docker de desarrollo se observó CSS obsoleto pese al bind mount actualizado; cuando ocurra, ejecutar ng cache clean dentro del frontend, reiniciarlo y esperar a que termine. Verificar los estilos efectivos del bundle antes de pedir una recarga.

## Mantenimiento de las revisiones

Las dos vistas del ranking usan coursePlacement y standingOf del dominio de ranking para calcular zonas de percentil y estados según puestos consecutivos. La vista compacta mantiene ausentes las métricas que la fuente no informa. Los métodos de World3dService se llaman directamente; los dobles de prueba implementan los mismos métodos requeridos. Se quitó de los tres idiomas la clave sin uso `hexWorld.readSummary`.

## Regresiones cubiertas en las revisiones

Los botones del HUD pueden conservar el foco sin desactivar WASD ni las flechas. Los campos editables y los diálogos siguen reservándose sus teclas, y World3dService conserva el bloqueo del overlay antes de cada creación asíncrona del controlador, también al recargar una unidad. El perfil conserva los cambios locales si la configuración persistida llega tarde. La navegación compacta de nodos usa el mismo destino RowAction que el modal de detalle y omite la navegación si no hay acción.

La página completa y el menú usan consecutiveCourseRows para obtener puestos consecutivos e índices de origen antes de limitar el menú a diez filas. Los índices originales conservan las métricas ante empates del backend. Si falta la identidad propia, solo se puede asociar a una posición original anónima cuando la coincidencia es única; ante un empate ambiguo se mantienen las filas anónimas y se agrega la propia aparte, sin inferir percentil ni estado de promoción. El menú consulta intencionalmente el ranking de todo el curso, por eso se quitaron el input de grupo y sus bindings sin uso. También se eliminó el cálculo obsoleto del resumen de lectura junto con su clave de idioma.

Los errores de carga del ranking, bienestar y equipamiento usan ErrorStateComponent, con semántica de alerta y acciones de reintento para cada recurso.

## Avisos del perfil y acceso a colores personalizados

MenuProfileComponent expone la plantilla profileStatus. WorldSettingsComponent muestra esa región dinámica en el pie mientras Perfil está activo, junto a las acciones Guardar/Cerrar; el perfil independiente reutiliza los mismos avisos con su propia acción Guardar. Los avisos de persistencia del avatar y de carga/error del saldo son independientes, así que una confirmación de guardado no oculta el reintento del saldo. El contenedor no duplica el botón Guardar.

Las paletas editables siempre muestran el selector arcoíris, incluso si la configuración empieza con un color predefinido con nombre. El selector recibe como valor inicial el color hexadecimal de la muestra actual o el primero disponible; al elegir otro color usa el flujo compartido de actualización entre el muelle y el menú. La capacidad de cada paleta es explícita: las guitarras A/B son variantes de textura del modelo y usan customColor=false, porque el renderizador y el sanitizador no aceptan RGB arbitrario en ese campo. La visibilidad del selector ya no depende de que el valor actual empiece con `#`.

## Secciones para estudiantes y activación del HUD con teclado

La lista de secciones reacciona al rol: las sesiones del equipo docente ven Opciones, Ranking y Perfil. Bienestar usa el mismo criterio de sesión estudiante que HexWorldPageComponent, de acuerdo con el guard de la página completa. Equipamiento usa PermissionsService.can('viewOwnInventory'), limitado al rol STUDENT porque el contrato actual de Accounting para `/me/items` autoriza por ese rol. La sección no debe ocultarse si una sesión estudiante válida no incluye `accounting.inventory.read` en la instantánea de capacidades; el equipo docente permanece bloqueado aunque esa clave figure allí. La misma capacidad controla el acceso al inventario propio en el marketplace del curso, por lo que este comportamiento por rol también se aplica allí intencionalmente. Si el backend publica más adelante el permiso de inventario de forma consistente en las capacidades, habrá que revisar esta compatibilidad según el contrato actualizado. El menú no permite seleccionar ni crear secciones no disponibles. Si cambia el rol y deja de permitir una sección ya visitada, se quita y el menú vuelve a Opciones. No se agregan capacidades, endpoints ni guards de ruta.

CharacterController deja que la barra espaciadora active botones, enlaces y resúmenes enfocados. WASD y las flechas siguen funcionando después de pulsar el HUD; los campos editables y los diálogos abiertos conservan sus teclas.
