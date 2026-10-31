# Navegación del archipiélago por secciones

El mapa muestra hasta cinco unidades por sección, en su orden global. Las islitas de zonas acompañan a su unidad y no cuentan para ese límite. Solo se construyen las islas de la sección visible; al cambiar se liberan sus geometrías, materiales y efectos.

## Recorrer y entrar

- La flecha 3D superior permite avanzar y la inferior regresar. Solo aparecen si existe una sección en esa dirección. Acercar el barco muestra la confirmación; el cambio requiere pulsarla o usar Enter.
- La vista 3D no muestra un cartel permanente de paginación. La alternativa sin WebGL conserva controles de texto para recorrer las secciones.
- Acercarse a cualquier lado de una isla la selecciona según su costa de colisión. Un margen de salida mayor evita que la selección parpadee en el límite. Al alejarse se cierra la ficha.
- Pulsar una isla dirige el barco hacia un punto de agua libre junto a su costa. El aro y una envolvente continua dorada y ámbar destacan la selección; el efecto no contiene pinchos y queda estático con movimiento reducido.
- La ficha permite entrar con el botón o Enter, respetando las reglas de bloqueo. No hay muelles, alineación ni una espera de atraque para abrir la unidad.
- Al cambiar de sección el barco aparece junto al acceso opuesto, fuera del radio de activación. Volver desde una unidad restaura la sección de la última isla visitada. Las celebraciones de desbloqueo muestran primero la sección de su isla.
- Inventario se accede desde Menú; se retira el acceso duplicado de la cabecera del archipiélago.

## Validación

Las pruebas cubren grupos de 0, 1, 5, 6 y 13 unidades, zonas dependientes, proximidad e histéresis, llegada por los diez biomas, confirmación de pasos, regreso desde unidades, bloqueos, alternativa sin WebGL y movimiento reducido. La página mantiene sus controles de teclado y usa el UI kit para las acciones DOM.

Para una revisión manual: recorrer dos secciones en ambos sentidos, acercarse y alejarse de una costa, confirmar una unidad abierta, probar otra bloqueada y volver al mapa. Comprobar también teclado, una ventana estrecha, zoom al 200 % y movimiento reducido. Las capturas finales y los gestos táctiles requieren comprobación en navegador; las pruebas de geometría no sustituyen esa evidencia visual.
