# Música y efectos del mapa

## Pistas por escenario

Las doce pistas OPUS proporcionadas se conservan en su formato original bajo src/assets/music/stages. StageMusicService selecciona solo el escenario resuelto; no descarga anticipadamente todas las pistas.

| Escenario        | Identificador y asset |
| ---------------- | --------------------- |
| Muelle           | harbor.opus           |
| Archipiélago     | archipelago.opus      |
| Pradera          | meadow.opus           |
| Oeste / desierto | desert.opus           |
| Nieve            | snow.opus             |
| Japón            | japan.opus            |
| Piratas          | pirate.opus           |
| Lava             | lava.opus             |
| Cementerio       | cemetery.opus         |
| Cyberpunk        | cyberpunk.opus        |
| Espacio          | space.opus            |
| Zombies          | zombie.opus           |

## Ciclo de reproducción

StageMusicService mantiene un único HTMLAudioElement, con loop y preload none. Seleccionar de nuevo la misma pista no la reinicia. Los cambios de etapa, sección o previsualización del bioma se resuelven sin depender de recrear la página. Las vistas sin asociación musical se detienen.

Cada entrada utiliza fade in de 600 ms. Antes de cambiar de pista o liberar el reproductor se aplica fade out de 600 ms. Se atenúa la pista anterior antes de iniciar la siguiente: no hay dos pistas sonando simultáneamente. La envolvente de transición se multiplica por el volumen actual, de modo que cambiar el volumen durante el fade también se aplica inmediatamente.

Una generación invalida promesas, reintentos y cambios de pista antiguos durante navegación rápida. Si play rechaza con NotAllowedError, el primer pointerdown o keydown reintenta la pista vigente y retira los listeners. Otros errores de audio no bloquean la navegación ni generan reintentos indefinidos.

Las páginas liberan la música al salir del muelle o mapa hacia otras pantallas y actividades. Los paneles internos mantienen la pista. La destrucción del servicio cancela timers/listeners y libera src y reproductor.

## Efectos independientes

AudioService utiliza Web Audio y un gain maestro alimentado por WorldAudioPreferences.effects. Las recompensas existentes, pisadas, clics y confirmaciones pasan por ese gain. Música y efectos no comparten reproductor ni cambian las preferencias de notificaciones.

CharacterController solicita pisadas solo cuando el personaje se desplaza realmente: caminar y correr usan distinta cadencia (0,43 y 0,26 segundos). Al detenerse o bloquear el movimiento se reinicia el intervalo, evitando pasos por mantener una tecla contra un obstáculo o abrir un panel.

WorldUiSoundDirective delega los clics de controles del mapa y editores. Ignora controles deshabilitados; AudioService evita duplicar el mismo clic. La marca data-world-sound=save utiliza una confirmación distinta al guardar el personaje. Los cambios de apariencia reutilizan el flujo de selección compartido con el muelle.

Los valores iniciales son música 30 % y efectos 50 %. El silencio no crea nuevas pisadas; un navegador sin Audio/Web Audio puede continuar navegando. Las pruebas simulan temporizadores y API multimedia, sin requerir altavoces ni autoplay habilitado.

## Pruebas

- stage-music.service.spec.ts: doce asociaciones, bucle, continuidad, fades, volumen, autoplay, navegación rápida y liberación.
- world-audio-preferences.service.spec.ts: defaults, límites, persistencia y almacenamiento no disponible.
- audio.service.spec.ts: gain compartido, silencio, clic único y confirmación diferenciada.
- character-controller.spec.ts: cadencia, movimiento real, bloqueo y ausencia de pisadas en reposo.
- world-ui-sound.directive.spec.ts: controles habilitados/deshabilitados y sonido de guardado.
- scripts/tests/roadmap-stage-music-assets.test.mjs: presencia de las doce pistas y cabeceras Ogg/Opus válidas.

La evidencia de ejecución y el recorrido manual requerido figuran en [validación](./world-menu-validation.md).

## Deployment and codec compatibility

Track URLs are relative to the document base (assets/music/stages), so deployments below a path such as /campus/ retain their configured base href. A regression test covers this deployment shape.

The twelve assets are Ogg containers carrying Opus. WebKit added this combination in Safari 18.4 on macOS Sequoia 15.4, iOS/iPadOS 18.4 and visionOS 2.4; see https://webkit.org/blog/16574/webkit-features-in-safari-18-4/. Safari version alone is not a sufficient compatibility guarantee. Unsupported decoder and network failures are recorded through LoggerService with only the stage and error name, without blocking navigation; this is a documented limitation, not cross-browser audio support. Supporting older Apple systems requires alternate AAC/MP3 assets and capability-based source selection. No fallback files are included in this change.

A non-autoplay play failure clears the selected-stage guard after logging. A subsequent explicit select of the same scene can retry, while a successful same-stage selection remains continuous. No timer or interaction retry is installed for unsupported codecs or network/decode failures; NotAllowedError retains its existing first-interaction retry and generation cancellation.
