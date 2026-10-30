# Paisaje inmersivo de Lava

## Comportamiento

En una etapa de Lava, **FX: on** sustituye la mesa y la tienda por una caldera volcánica. El recorrido conserva su altura y sus edificios: los lagos superiores descansan sobre bases de basalto y algunas de sus orillas alimentan cascadas hacia un lago inferior. Las mesetas exteriores, los volcanes del horizonte, los cristales, los árboles carbonizados, las criaturas, el humo y las brasas son decorado.

**FX: off** recupera el fondo, la iluminación y los materiales del tablero del tema activo, tanto `tabletop` como `arcade`. No cambia el generador de etapas, el progreso, los permisos, las colisiones ni los hexágonos transitables. Nieve y los demás biomas conservan su comportamiento.

## Responsabilidades y recursos

- `engine/lava-scenery.ts` construye un paisaje procedural determinista. Recibe el centro, el radio, el tamaño de los hexágonos, la huella existente y las orillas que pueden desbordar. Todos esos puntos están en coordenadas del mundo; el grupo resultante usa el centro como origen local.
- `World3dService` integra el grupo, aplica el estado de FX y presta el shader de lava a las superficies existentes. Guarda sus materiales originales y los restaura **antes** de liberar el shader compartido.
- El paisaje posee sus geometrías, materiales, luces e instancias. No usa GLB nuevos ni libera recursos del caché de assets. `dispose()` es idempotente y también se ejecuta si la construcción lanza una excepción.
- Si falla el decorado, el servicio registra el error y mantiene el tablero jugable. Activar FX después de ese fallo no oculta la mesa ni deja superficies apuntando a un shader eliminado. Una nueva inicialización puede intentar construirlo otra vez.
- El cielo requiere ampliar el plano lejano de la cámara en mapas grandes. El alcance original se conserva y se restaura al apagar FX, reconstruir o salir del paisaje. No se modifica el plano cercano ni el control de cámara.

## Distribución y movimiento

La colocación de mesetas comprueba la distancia a **toda** la huella del mapa, incluidos lagos e islotes. La separación mantiene el relieve fuera del recorrido incluso cuando la etapa es alargada, está desplazada del origen o tiene ramificaciones. Las orillas exteriores se detectan por vecinos axiales; hay un límite de 18 desbordes del tablero para mantener acotado el decorado.

El paisaje contiene hasta 38 mesetas, 11 volcanes, 420 rocas instanciadas, 850 brasas y cinco criaturas. Las ramas, los cristales y las agujas estáticas se agrupan por material; las rocas, las bases y el humo usan instancias. Se conserva la geometría visible al agruparla. Estas cantidades no son una garantía de FPS: los edificios existentes, el tamaño de la etapa, la resolución y el dispositivo también influyen.

El shader usa coordenadas del mundo para evitar que cada hexágono reinicie el patrón de lava. El tiempo pertenece a cada paisaje; una etapa no comparte animación ni recursos desechables con otra. Con movimiento reducido se congela el estado y se evitan las nuevas cargas de posiciones de partículas e instancias. Los deltas negativos o no finitos no hacen avanzar la animación.

Los objetos decorativos no participan en raycasts. No pueden interceptar la selección de torres o el movimiento por clic. El control de FX, sus textos traducidos y los controles de teclado son los existentes.

## Pruebas y revisión manual

Las pruebas junto al código cubren:

- Relieve, cascadas, cielo y volcanes; separación en mapas pequeños, grandes, desplazados y ramificados.
- Distribución determinista e invariancia de los puntos recibidos.
- Ausencia de intersecciones seleccionables del decorado y agrupación de elementos estáticos.
- Recursos independientes por mundo, liberación única, construcción fallida y actualizaciones después de `dispose()`.
- Movimiento reducido, deltas inválidos y pausa de las transferencias de partículas.
- FX repetido en ambos temas, carga tardía del fondo, cambio de bioma y recuperación de materiales.
- Proyección original de cámara y conservación de layout, transitabilidad y colisiones.

Ejecutar las pruebas oficiales del motor con un solo worker cuando la memoria sea limitada:

```sh
VITEST_MAX_WORKERS=1 npx ng test --watch=false --include='src/app/features/roadmap/engine/**/*.spec.ts'
```

La suite directa de geometría también puede ejecutarse sin WebGL:

```sh
npx vitest run src/app/features/roadmap/engine/lava-scenery.spec.ts --config vitest-base.config.ts --environment jsdom --maxWorkers 1
```

En Windows PowerShell, establecer el límite con `$env:VITEST_MAX_WORKERS='1'`. Antes de publicar, ejecutar `npm run verify` y `npm run ui:review:pr`. El build de producción corresponde al CI; no ejecutar `ng build` localmente según `AGENTS.md`.

Para la revisión visual:

1. Abrir una etapa de Lava y activar FX. Comprobar las cascadas, el lago inferior, el cielo y el horizonte al girar la cámara.
2. Alternar FX varias veces en `tabletop` y `arcade`. Con FX apagado deben regresar la mesa, el fondo y los materiales previos.
3. Seleccionar torres y recorrer el camino. El decorado no debe interceptar los clics.
4. Activar movimiento reducido. La escena permanece visible y estática.
5. Salir a Nieve u otro bioma y volver; comprobar que no quede paisaje ni iluminación de Lava en la otra etapa.
6. Repetir en una etapa extensa y con una ventana estrecha. Comprobar que el horizonte no desaparezca al llegar al extremo del mapa.

Las capturas con un layout de prueba verifican la geometría y la compilación de shaders del motor real, pero no prueban autenticación, permisos ni integración con el gateway. Esa distinción debe conservarse en la evidencia del PR.

## Integración

| Contrato                       | Cambios |
| ------------------------------ | ------- |
| API y llamadas entre servicios | Ninguno |
| Eventos y organización         | Ninguno |
| Permisos, rutas y menús        | Ninguno |
| Flyway y bases de datos        | Ninguno |
| Dependencias y GLB             | Ninguno |

El alcance del PR es el paisaje de Lava y sus pruebas. El nombre previo de la rama de trabajo no implica una nueva versión inmersiva de Nieve.
