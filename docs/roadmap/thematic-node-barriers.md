# Bloqueos temáticos de nodos

Los nodos cerrados del mundo hexagonal 3D reemplazan el humo gris por una envoltura propia de su bioma. El candado tridimensional conserva una señal común, orientada hacia la cámara: el estado se reconoce por su forma, además del color.

| Bioma del motor | Ambiente     | Bloqueo                                              |
| --------------- | ------------ | ---------------------------------------------------- |
| `desert`        | Lejano Oeste | Tablas cruzadas y cadenas                            |
| `meadow`        | Pradera      | Raíces, enredaderas y hojas                          |
| `pirate`        | Pirata       | Lona, redes, cuerdas y maderas                       |
| `snow`          | Nieve        | Cristal de hielo y escarcha                          |
| `lava`          | Lava         | Costra de basalto, brasas y bandas de metal          |
| `space`         | Espacio      | Cúpula de energía con meridianos luminosos           |
| `japan`         | Japón        | Velo espiritual con cuerda sagrada y sellos de papel |
| `cyberpunk`     | Cyberpunk    | Jaula holográfica con líneas de escaneo              |
| `zombie`        | Zombi        | Barricada de cuarentena con franjas de peligro       |
| `cemetery`      | Cementerio   | Bruma espectral con cadenas                          |

## Comportamiento

`engine/node-barriers.ts` construye geometría procedural, sin descargar modelos ni texturas adicionales. Las piezas de cada envoltura se agrupan por material (2–6 mallas de envoltura, más 3 del candado). Cuando corresponde, una malla adicional reúne una silueta del edificio real, sin texturas, colores de vértices ni luces emisivas. La bruma usa un shader de densidad suave y deriva lenta. El hielo usa una envolvente convexa irregular, facetas translúcidas y aristas de escarcha; su color no depende de que la escena nocturna tenga iluminación intensa.

El motor registra la arquitectura ya normalizada de desafíos y anexos, junto con sus indicadores. La envoltura se dimensiona usando los límites reales del modelo, incluso si tiene un origen desplazado. Los volúmenes orgánicos y mágicos conservan una base circular; el hielo tiene espacio alrededor de las torres estrechas. Mientras está cerrado, se ocultan el edificio original y sus indicadores. Nieve, Espacio, Japón, Cyberpunk y Cementerio muestran una silueta tenue del edificio dentro de la barrera translúcida; Lejano Oeste y Pradera conservan la forma de su arquitectura apagada debajo de tablas o raíces. Los acentos de fachada independientes de Cyberpunk también se retiran. Los caminos, las colisiones y las reglas de acceso no cambian. Los anexos siguen su propio `isOpenNode`, independientemente de su torre. Los desafíos teóricos representados por un guardián lunar también reciben una barrera; el bibliotecario queda fuera.

Al abrir un nodo se restaura la visibilidad original y la barrera se retrae durante 650 ms. Con FX apagado o movimiento reducido se retira inmediatamente. El candado y la envoltura cerrada siguen presentes con FX apagado. El archipiélago conserva su niebla de islas: este cambio pertenece a los nodos del mundo hexagonal.

Las geometrías y materiales de las envolturas tienen dueño propio. Se liberan al retirarlas, al cambiar de bioma o al destruir el mundo. No se modifica ni se libera la geometría o el material compartido del edificio.

## Revisión local

```sh
node scripts/3d/preview-node-barriers.mjs
```

Abrir `http://127.0.0.1:5186/node-barriers`. La galería usa el módulo de producción sobre los modelos reales de cada bioma, seleccionados por el generador y ajustados con sus funciones de normalización. `?biome=snow` muestra Nieve ampliada. Clic, Enter o Espacio alternan el bloqueo. Es una herramienta de inspección local, sin rutas ni configuración nuevas en la aplicación.

Con esa vista encendida:

```sh
node scripts/3d/check-node-barriers.mjs
```

Comprueba diez variantes, límite de mallas, desbloqueo, teclado y movimiento reducido; guarda capturas de escritorio y móvil en `evidence/node-barriers/`. En Windows usa Chrome instalado; en otros sistemas usa el Chromium de Playwright.

```sh
ng test --watch=false --include='src/app/features/roadmap/engine/world-3d*.spec.ts' --include='src/app/features/roadmap/engine/node-barriers.spec.ts' --include='src/app/features/roadmap/domain/world-gen/fog-spots.spec.ts'
npm run verify
```

Estas comprobaciones cubren geometría, visibilidad, liberación de recursos y regresiones del motor. La galería no sustituye una validación de sesión, progreso o permisos contra el gateway real. No se modifican endpoints, permisos, organizaciones ni contratos entre servicios.

## Contratos y ciclo de vida

`World3dService` registra cada modelo después de ajustar sus dimensiones y posición. Los ids de ubicación llevan prefijos `module:` y `attachment:` para evitar colisiones; `nodeId` conserva el id que decide `isOpenNode`. Los nodos de inicio, biblioteca y mercado no se registran como desafíos cerrados.

`NodeBarriers.sync` recibe la lista completa de ubicaciones y reconcilia las barreras existentes. Una ubicación estable reutiliza su barrera; una ubicación retirada libera sus recursos y restaura el modelo. Si el mismo id recibe un modelo nuevo, primero se retira la envoltura anterior. Cambiar de bioma o destruir el mundo usa el mismo cierre idempotente.

La visibilidad original de cada modelo e indicador se recuerda una sola vez. Un indicador que estaba oculto antes del bloqueo no se vuelve visible al desbloquear. Los refrescos de progreso no reinician la animación de retirada y no disparan la animación de crecimiento del mundo sobre modelos que la barrera mantiene ocultos.

La silueta estática copia únicamente posiciones e índices a una geometría propia y agrupada. No toma poses de esqueletos animados ni reutiliza materiales emisivos del modelo. Liberar esta geometría nunca dispone los buffers o materiales del cache de GLB. La barrera no intercepta raycasts y no se agrega a los obstáculos de navegación.

## Matriz de regresión

| Riesgo                                               | Cobertura automatizada                                                                                 |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Mostrar un nodo abierto como bloqueado               | Lista con todos los nodos abiertos sin asignar envolturas ni cambiar visibilidad                       |
| Mezclar las reglas de torre y anexo                  | Un anexo abierto sigue visible con su torre cerrada; caminos intactos                                  |
| Perder visibilidad original                          | Matriz de los diez biomas, indicadores inicialmente ocultos y fuente inicialmente invisible            |
| Dejar barreras o modelos ocultos al cambiar el mundo | Retiro de ubicaciones, reemplazo con el mismo id, cambio de bioma y destrucción repetida               |
| Filtrar o disponer recursos compartidos              | Espías sobre geometrías y materiales originales, liberación única de los recursos propios              |
| Animación de desbloqueo que nunca termina            | Refrescos repetidos, cierre durante retirada e interrupción por FX apagado o movimiento reducido       |
| Candado ilegible al girar la cámara                  | Orientación hacia cámara, posición frontal y vista cenital con coordenadas finitas                     |
| Medir mal edificios con padres transformados         | Posición, rotación y escala del padre conservadas; medición en coordenadas del mundo                   |
| Modelos vacíos o selección bloqueada por adornos     | Límites alternativos finitos y raycast decorativo vacío                                                |
| Luces activas sobre edificios cerrados               | Acentos separados de Cyberpunk ocultos y restaurados junto a la arquitectura                           |
| Diferencias entre el concepto y lo que dibuja WebGL  | Diez modelos reales: bloqueo/desbloqueo de cada bioma, errores de shaders, escritorio, móvil y teclado |

## Verificación de la aplicación completa

### Resultados de esta entrega

La suite completa se ejecutó sobre develop `6b1c3668f`. Antes de publicar se integró además develop `2769c829a`: se repitieron 284 archivos de Cursos, Organizaciones, integración y bloqueos (3.525 pruebas aprobadas), además del embed de nodos y los diccionarios (118 pruebas aprobadas). `npm run verify` y el chequeo de tipos también se repitieron sobre esa integración final.

El corte publicado incorpora además develop `416dd4bf7`: sus 32 specs modificados más bloqueos y diccionarios aprobaron 1.141 pruebas en 35 archivos. Otros cuatro specs de servicios y formulario afectados aprobaron 229 pruebas. La verificación estática y TypeScript se repitieron sobre este corte. Los conteos de estas repeticiones no se suman al total de la suite completa, porque incluyen pruebas ya ejecutadas.

- Suite Angular completa: 1.948 archivos, 31.480 pruebas aprobadas, tres `todo` y un fallo esperado preexistentes. Inventario validado por unión de lotes, sin archivos omitidos. El primer lote se repitió completo tras corregir claves portuguesas faltantes de historial de quiz y ciclo de vida; su ejecución original fallida se conserva en los logs locales.
- Bloqueos: 19 casos adicionales; 26 pruebas del controlador y dos de integración con el mundo.
- Suites auxiliares: 87 pruebas de mocks, 38 del harness, 119 de UI review, 14 de assets con Vitest y 47 de assets/contratos con el runner de Node, aprobadas.
- TypeScript de la aplicación sin errores. Galería WebGL: diez biomas bloqueados, desbloqueados y bloqueados nuevamente; sin errores de página ni shaders, con capturas de escritorio, móvil y nieve.
- UI review contra `origin/develop`: sin bloqueadores nuevos ni sugerencias. El build de producción queda a cargo de CI; no se ejecutaron los E2E de autenticación contra el gateway real.

Las capturas siguientes son del renderer y los modelos reales, no imágenes conceptuales:

![Diez bloqueos temáticos](node-barriers-previews/desktop.png)

![Hielo transparente con silueta interior](node-barriers-previews/snow.png)

Para limitar la presión de memoria, ejecutar una tarea pesada por vez. La suite completa se puede lanzar en PowerShell con:

```powershell
$env:VITEST_MAX_WORKERS = '1'
$env:NG_BUILD_MAX_WORKERS = '1'
node node_modules/@angular/cli/bin/ng.js test --watch=false
node node_modules/typescript/bin/tsc --project tsconfig.app.json --noEmit
npm run verify
npm run test:mock
npm run test:harness
npm run test:ui-review
```

No se ejecuta `ng build` local: el repositorio reserva el build de producción para CI. Un resultado verde de la galería o de las pruebas específicas no sustituye la suite completa ni el chequeo de tipos de toda la aplicación.

En equipos donde la compilación de todos los specs juntos agota la memoria, hay una alternativa que mantiene el inventario completo:

```sh
node scripts/tests/run-angular-suite-batches.mjs --batch-size=80
```

El script descubre todos los `src/**/*.spec.ts` con `rg`, los ordena y asigna cada archivo exactamente una vez. Invoca el runner Angular original con los mismos límites de tiempo y un único worker; no desactiva pruebas ni cambia aserciones. Guarda el manifiesto, los logs y los resultados de cada lote en `evidence/node-barriers/full-suite-batches/`, y devuelve error si falla cualquier lote. Las pruebas `todo` preexistentes siguen identificadas por el runner y no se cuentan como ejecutadas.

Si la vista sigue mostrando la niebla anterior, confirmar primero rama, carpeta montada y resultado de compilación del servidor. Una recarga no corrige una compilación fallida: revisar los errores del contenedor y comprobar que el JavaScript servido contiene `barrier-ice` y `barrier-silhouette` antes de volver a probar el mapa.
