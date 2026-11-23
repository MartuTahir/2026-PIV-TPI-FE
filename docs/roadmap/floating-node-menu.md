# Índice flotante de nodos

## Comportamiento

El mundo comienza con el índice cerrado. El botón **Nodos · N**, debajo de la barra del mundo, abre un popover de 300 px, limitado por el ancho disponible. Su altura sigue el contenido hasta un máximo de 28 rem o 60 % de la ventana (55 % en móvil); el resto se recorre con desplazamiento vertical.

Cada fila muestra el nombre permitido, un icono de estado y dos acciones independientes. Los nodos completados se incluyen sin plegarlos. La estrella indica el siguiente recomendado. Los nombres largos se recortan visualmente y permanecen completos en los nombres accesibles de las acciones.

- **Ir al nodo** cierra el índice, resalta y enfoca el destino y conserva la navegación existente mediante el parámetro de URL `node`. Localizar un nodo bloqueado no lo desbloquea ni permite acceder a su contenido. La cámara respeta la preferencia de movimiento reducido.
- **Más detalles** cierra el índice y abre el modal central solicitado para consultar estado, tipo, obligatoriedad, requisitos, fecha o motivo de bloqueo disponibles. No inicia una lectura ni un desafío.
- **Ir al requisito** aparece cuando se conoce un requisito accesible. Usa un destino diferente del botón Ir de la fila: este último siempre apunta al nodo de esa fila.

Los nombres restringidos siguen siendo genéricos, como Contenido 1. No se consulta contenido privado para completar el modal. Los mensajes de carga, error, reintento y lista vacía, así como los enlaces de zonas, se conservan dentro del popover.

## Componentes y accesibilidad

Se reutilizan GenericPopover, GenericIconButton, GenericTooltip, GenericModal y OverlayFocusDirective del UI kit y de la aplicación. El listado de dominio expone `compact` y `detailsRequested`; el modo anterior sigue disponible para los consumidores existentes. NodeMenuDetailComponent recibe únicamente el modelo de presentación seguro y emite cierre o navegación; no modifica el progreso.

El modal central se mantiene por elección explícita del usuario para esta experiencia de mapa. Permite consultar información puntual sin mantener una columna ni un drawer sobre el mundo. No se abre automáticamente y se cierra con Escape, el fondo o Cerrar.

Escape y el clic exterior cierran el popover. El foco regresa al botón Nodos, que permanece montado al cerrar la lista y sirve también como retorno del detalle. El modal mueve y atrapa el foco mediante OverlayFocusDirective. Los controles del mundo se bloquean mientras el índice o su modal están abiertos. Los estados cuentan con nombres accesibles y tooltips; no dependen solo del color. Las etiquetas nuevas están traducidas a español, inglés y portugués.

Los colores, bordes y espaciado consumen los tokens existentes del menú de ajustes. No se agregan APIs ni migraciones del backend.

## Verificación

Pruebas automatizadas:

- UnitNodeListComponent: filas compactas, inclusión de completados y bloqueados, separación entre Ir y Más detalles, privacidad y reglas existentes.
- NodeMenuDetailComponent: cerrado inicial, detalle disponible, requisitos de bloqueados, ausencia de acciones sin destino y cierre.
- HexWorldPageComponent: cerrado inicial, apertura, Escape, retorno del foco, detalle sin navegación, enlaces y reglas de acceso.
- World3dService: enfoque de una posición sin desbloqueo y movimiento reducido.
- CharacterController: liberar el bloqueo del menú conserva el destino recién elegido.

Ejecutar los specs de esos componentes con `ng test --no-watch --include <ruta>` y después `npm run verify`. No ejecutar `ng build` localmente.

Revisión visual en escritorio y móvil: confirmar que no hay columna persistente, que el panel cabe en la ventana, que títulos largos y listas extensas no provocan desplazamiento horizontal y que el modal conserva foco, contraste y acciones visibles. Comprobar también sonido, efectos y cámaras del menú de ajustes.

## Validación y publicación

La matriz y los resultados de esta entrega se registran en [validación del menú](./world-menu-validation.md). Las capturas existentes de componentes aislados están en docs/evidence/floating-node-menu; no equivalen a una nueva validación autenticada de todas las pantallas del juego.

La rama feature/roadmap-floating-node-menu integra el índice flotante, [el menú del mapa](./world-menu.md) y [música y efectos](./stage-audio.md). El PR se publica como borrador contra develop; los cambios quedan disponibles para revisión, sin fusionarlos.
