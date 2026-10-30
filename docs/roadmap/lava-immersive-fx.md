# Paisaje inmersivo de Lava

## Comportamiento

En una etapa de Lava, **FX: on** sustituye la mesa y la tienda por una caldera volcánica. El recorrido conserva su altura: los lagos superiores descansan sobre bases de basalto y algunas de sus orillas alimentan cascadas hacia un lago inferior. Las mesetas exteriores, los volcanes del horizonte, los cristales, los árboles carbonizados, las criaturas, el humo y las brasas son decorado.

**FX: off** recupera el fondo, la iluminación y los materiales del tablero del tema activo, tanto `tabletop` como `arcade`. No cambia el generador de etapas, el progreso, los permisos, las colisiones ni los hexágonos transitables. Nieve y los demás biomas conservan su comportamiento.

## Responsabilidades y recursos

- `engine/lava-scenery.ts` construye un paisaje procedural determinista. Recibe el centro, el radio, el tamaño de los hexágonos, la huella existente y las orillas que pueden desbordar. Todos esos puntos están en coordenadas del mundo; el grupo resultante usa el centro como origen local.
- `World3dService` integra el grupo, aplica el estado de FX y presta el shader de lava a las superficies existentes. Guarda sus materiales originales y los restaura **antes** de liberar el shader compartido.
- El paisaje posee sus geometrías, materiales, luces e instancias. No usa GLB nuevos ni libera recursos del caché de assets. `dispose()` es idempotente y también se ejecuta si la construcción lanza una excepción.
- Si falla el decorado, el servicio registra el error y mantiene el tablero jugable. Activar FX después de ese fallo no oculta la mesa ni deja superficies apuntando a un shader eliminado. Una nueva inicialización puede intentar construirlo otra vez.
- El cielo requiere ampliar el plano lejano de la cámara en mapas grandes. El alcance original se conserva y se restaura al apagar FX, reconstruir o salir del paisaje. No se modifica el plano cercano ni el control de cámara.

## Edificios de Lava

Los tres GLB proporcionados para esta etapa se usan con FX encendido y apagado. `domain/world-gen/lava-kit.ts` asigna fortaleza, torre de desafío y anexo sin modificar IDs, conexiones, requisitos ni coordenadas del layout. Los otros biomas conservan su catálogo.

Los archivos están en `src/assets/roadmap/world/Hexagon/Assets/gltf/decoration/lava/`, con nombres normalizados para servidores sensibles a mayúsculas. Se copiaron sin reducir polígonos ni alterar el archivo de origen:

| Archivo de origen   | Archivo incorporado  | Tamaño original X × Y × Z | Huella máxima X/Z en el mapa |
| ------------------- | -------------------- | ------------------------- | ---------------------------- |
| `anexosLava.glb`    | `anexos_lava.glb`    | 5.253 × 3.120 × 3.255     | 1.6                          |
| `desafioLava.glb`   | `desafio_lava.glb`   | 6.949 × 7.027 × 8.340     | 1.9                          |
| `fortalezaLava.glb` | `fortaleza_lava.glb` | 10.850 × 8.180 × 10.890   | 3.2                          |

`engine/lava-buildings.ts` normaliza el tamaño dentro de un grupo hijo, centra el edificio y apoya su punto más bajo en el terreno con un margen de 0.02. Conserva la transformación del nodo y evita acumular escala al volver a ajustar. Esto compensa también las bases bajo el origen de la torre y la fortaleza. El icono del anexo se coloca sobre el volumen del nuevo modelo.

`AssetCacheService.loadStaticBuilding()` reutiliza el agrupado estático seguro y la propiedad de recursos del caché por mundo. El método previo de Desierto delega en él sin cambiar su contrato. Los modelos de Lava no tienen texturas externas ni animaciones; las mallas compatibles se agrupan por material sin simplificar sus triángulos. Los GLB suman aproximadamente 5.48 MB de transferencia sin comprimir.

## Distribución y movimiento

La colocación de mesetas comprueba la distancia a **toda** la huella del mapa, incluidos lagos e islotes. La separación mantiene el relieve fuera del recorrido incluso cuando la etapa es alargada, está desplazada del origen o tiene ramificaciones. Las orillas exteriores se detectan por vecinos axiales, incluyendo las crestas como terreno ocupado; hay un límite de 18 desbordes del tablero para mantener acotado el decorado. Los anillos de cada terraza interpolan entre la base sumergida y la cima para que sus paredes asciendan también cuando la cima tiene altura negativa; el último anillo cierra la superficie superior.

El paisaje contiene hasta 38 mesetas, 11 volcanes, 420 rocas instanciadas, 850 brasas y cinco criaturas. Las ramas, los cristales y las agujas estáticas se agrupan por material; las rocas, las bases y el humo usan instancias. Se conserva la geometría visible al agruparla. Estas cantidades no son una garantía de FPS: los edificios existentes, el tamaño de la etapa, la resolución y el dispositivo también influyen.

El shader usa coordenadas del mundo para evitar que cada hexágono reinicie el patrón de lava. El tiempo pertenece a cada paisaje; una etapa no comparte animación ni recursos desechables con otra. Las brasas y el humo reciben atributos estáticos y comparten el uniforme `uTime`: sus posiciones y matrices de instancia no se reescriben cada frame. Con movimiento reducido se congela ese tiempo. Los deltas negativos o no finitos no hacen avanzar la animación.

La luz puntual pertenece al paisaje pero se añade directamente a la escena, fuera del grupo que oculta FX. Apagar FX pone su intensidad en cero y mantiene constante la cantidad de luces visibles para evitar variantes de shader por ese toggle. `dispose()` retira y libera también esa luz. Esto no garantiza ausencia de tirones: los cambios de materiales y de niebla conservan sus propias variantes, y el rendimiento necesita medición en dispositivos reales.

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
- Catálogo de GLB de Lava, normalización idempotente, bases desplazadas y separación de los otros biomas.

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

Las capturas con un layout de prueba verifican la geometría y la compilación de shaders del motor real, pero no prueban autenticación, permisos ni integración con el gateway. Esa distinción debe conservarse en la evidencia del PR. Las capturas y los informes de revisión no se incorporan al árbol del repositorio.

Antes de salir de draft falta una prueba en celular físico: registrar modelo, resolución, FPS y tirones al alternar FX, gestos de cámara y comportamiento con movimiento reducido. Una emulación de viewport o el renderizado por software no sustituye esa medición. También deben ejecutarse correctamente el build de producción y los controles remotos; un estado `local-verify` verde no los reemplaza.

## Integración

| Contrato                       | Cambios                                              |
| ------------------------------ | ---------------------------------------------------- |
| API y llamadas entre servicios | Ninguno                                              |
| Eventos y organización         | Ninguno                                              |
| Permisos, rutas y menús        | Ninguno                                              |
| Flyway y bases de datos        | Ninguno                                              |
| Dependencias                   | Ninguna                                              |
| GLB                            | Tres edificios de Lava proporcionados por el usuario |

El alcance del PR es el paisaje de Lava y sus pruebas. El nombre previo de la rama de trabajo no implica una nueva versión inmersiva de Nieve.
