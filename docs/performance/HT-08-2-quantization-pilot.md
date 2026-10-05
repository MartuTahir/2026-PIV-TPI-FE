# T-08.2 — Piloto de `KHR_mesh_quantization`

## Identificación

| Campo            | Valor                                                                     |
| ---------------- | ------------------------------------------------------------------------- |
| Historia / tarea | HT-08 / T-08.2                                                            |
| Fecha local      | 2026-10-02                                                                |
| Rama             | `feature/t-08-2-quantization-pilot`                                       |
| Base             | `origin/develop`                                                          |
| Commit base      | `eedf3a04269d9b3a9a4b5c854601a1cf53d8faeb`                                |
| Baseline         | T-08.1 aprobada y mergeada mediante PR #175                               |
| SO               | Windows 11 Pro 10.0.26200                                                 |
| CPU              | Intel Core i5-10300H @ 2.50 GHz                                           |
| RAM              | 15,84 GiB                                                                 |
| Node             | 22.20.0                                                                   |
| npm              | 10.9.3                                                                    |
| Navegador        | Google Chrome 154.0.8037.93, headless                                     |
| Loader probado   | `GLTFLoader` de Three.js r160, igual al importado por el mundo actual     |
| Herramienta      | `@gltf-transform/cli@4.5.1` ejecutada con `npx`; no se agregó al proyecto |

Este piloto usa como referencia la [baseline aprobada de T-08.1](./HT-08-1-3d-baseline.md).
No reemplaza assets productivos, no modifica el frontend y no inicia T-08.3.

## Muestra

Se procesaron copias de cuatro modelos representativos:

- `Skeleton_Warrior.glb`: skinning y 95 animaciones;
- `cactus_3.glb`: asset estático cuyo peso está dominado por una textura embebida;
- `Spaceprobe-dec.glb`: asset espacial estático cuyo peso está dominado por una textura embebida;
- `avatar-low-poly-approved.glb`: 203 mallas skinned, colores de vértice, contrato modular y 3 animaciones.

Los originales permanecen sin cambios bajo `src/assets`. Los GLB cuantizados se generaron
temporalmente en `evidence/t-08-2/optimized` para ejecutar las validaciones, pero se excluyen
del commit. Se conservan sus tamaños, hashes, resultados de carga y capturas como evidencia.

## Técnica y comando

Se aplicó exclusivamente cuantización de atributos de vértice. `WEIGHTS_*` quedó fuera del patrón.

```powershell
npx --yes @gltf-transform/cli@4.5.1 quantize INPUT.glb OUTPUT.glb `
  --pattern "{POSITION,NORMAL,TEXCOORD_*,COLOR_*}" `
  --quantize-position 14 `
  --quantize-normal 10 `
  --quantize-texcoord 12 `
  --quantize-color 8 `
  --quantization-volume mesh
```

Los outputs declaran `KHR_mesh_quantization` como extensión requerida. No necesitan Draco,
Meshopt, KTX2 ni cambios en el `GLTFLoader` actual.

| Atributo             | Original               | Cuantizado                                    |
| -------------------- | ---------------------- | --------------------------------------------- |
| `POSITION`           | `FLOAT` (5126)         | `SHORT` (5122), 14 bits efectivos             |
| `NORMAL`             | `FLOAT` (5126)         | `SHORT` normalizado (5122), 10 bits efectivos |
| `TEXCOORD_0`         | `FLOAT` (5126)         | `UNSIGNED_SHORT` (5123), 12 bits efectivos    |
| `COLOR_0` del avatar | `FLOAT` (5126)         | `UNSIGNED_BYTE` normalizado (5121), 8 bits    |
| `JOINTS_0`           | `UNSIGNED_BYTE` (5121) | sin cambio                                    |
| `WEIGHTS_0`          | `FLOAT` (5126)         | `FLOAT` (5126), no cuantizado                 |

## Resultado de tamaño

| Modelo                         |                      Original |                    Cuantizado |                 Reducción | Calidad visual                         | Animación OK                     |
| ------------------------------ | ----------------------------: | ----------------------------: | ------------------------: | -------------------------------------- | -------------------------------- |
| `Skeleton_Warrior.glb`         |       4.863.620 B / 4,638 MiB |       3.940.976 B / 3,758 MiB |       922.644 B / 18,97 % | Sin degradación visible en `Walking_A` | Sí; 95/95 clips pasan smoke test |
| `cactus_3.glb`                 |       3.708.692 B / 3,537 MiB |       3.660.620 B / 3,491 MiB |         48.072 B / 1,30 % | Sin degradación visible                | No aplica                        |
| `Spaceprobe-dec.glb`           |       2.107.760 B / 2,010 MiB |       2.076.048 B / 1,980 MiB |         31.712 B / 1,50 % | Sin degradación visible                | No aplica                        |
| `avatar-low-poly-approved.glb` |       1.916.676 B / 1,828 MiB |         883.792 B / 0,843 MiB |     1.032.884 B / 53,89 % | Sin degradación visible en `walk`      | Sí; 3/3 clips pasan smoke test   |
| **Total de la muestra**        | **12.596.748 B / 12,013 MiB** | **10.561.436 B / 10,072 MiB** | **2.035.312 B / 16,16 %** | —                                      | —                                |

### Control de reempaquetado

glTF Transform reserializa el contenedor aun con el comando no optimizante `copy`. Para no
atribuir toda esa diferencia a la cuantización, se ejecutó un control temporal que no se conserva
en el repositorio.

| Modelo     |    Original | Control `copy` |  Cuantizado | Reducción por reescritura | Reducción incremental vs. `copy` |
| ---------- | ----------: | -------------: | ----------: | ------------------------: | -------------------------------: |
| Skeleton   | 4.863.620 B |    4.517.556 B | 3.940.976 B |                    7,12 % |                          12,76 % |
| Cactus     | 3.708.692 B |    3.708.108 B | 3.660.620 B |                    0,02 % |                           1,28 % |
| Spaceprobe | 2.107.760 B |    2.107.232 B | 2.076.048 B |                    0,03 % |                           1,48 % |
| Avatar     | 1.916.676 B |    1.877.512 B |   883.792 B |                    2,04 % |                          52,93 % |

Los hashes y valores del control están en
[`copy-control-results.json`](./evidence/t-08-2/copy-control-results.json).

## Validación estructural y funcional

La comparación completa y los hashes se encuentran en
[`pilot-analysis.json`](./evidence/t-08-2/pilot-analysis.json). El análisis se puede repetir con
[`analyze-pilot.mjs`](./evidence/t-08-2/analyze-pilot.mjs).

En los cuatro modelos se confirmó:

- misma cantidad de triángulos y primitivas;
- preservación de nombres de nodos y mallas;
- materiales funcionalmente iguales;
- imágenes embebidas idénticas byte a byte;
- mismos nombres, canales, interpolaciones, accessors y duraciones de animación;
- `GLTFLoader` r160 cargó original y cuantizado sin decoder adicional.

### Animaciones

- Skeleton: se conservaron los 95 nombres y todas sus duraciones. Los accessors de animación son
  numéricamente idénticos. El smoke test reprodujo 95/95 clips en ambas variantes. La captura usa
  `Walking_A` en el 42 % de su duración de `1,0666667223 s`.
- Avatar: se conservaron `idle` (`1,6666666269 s`), `sprint` (`0,875 s`) y `walk`
  (`1,0416666269 s`). Los tres clips pasaron el smoke test. La captura muestra `walk` tras `0,7 s`.

### Skinning e inverse bind matrices

No se exigió igualdad estructural byte a byte. Con `quantization-volume=mesh`, glTF Transform
duplicó el skin compartido para almacenar inverse bind matrices ajustadas por malla:

| Modelo   | Skins originales | Skins cuantizados | Nodos skinned antes/después | Joints                               |
| -------- | ---------------: | ----------------: | --------------------------: | ------------------------------------ |
| Skeleton |                1 |                 9 |                       9 / 9 | Los mismos 41 joints en cada binding |
| Avatar   |                1 |               136 |                   203 / 203 | Los mismos 18 joints en cada binding |

Esto es una diferencia estructural esperada, no una pérdida del rig. Todos los nodos skinned
mantienen su malla y el mismo conjunto ordenado de joints.

`WEIGHTS_0` permaneció en `FLOAT`. En el avatar, sus 116.448 valores son numéricamente idénticos.
En Skeleton, 57 de 20.192 valores fueron reserializados con una diferencia máxima de
`2,9802322387695312e-8`; no hubo cuantización de weights ni deformación visible.

### Contrato modular del avatar

Ambos archivos se cargaron mediante la función productiva `createModularAvatar`, no solo mediante
un visor genérico. Original y cuantizado obtuvieron:

- contrato modular válido;
- todos los slots/nombres requeridos presentes;
- 12.278 triángulos;
- 1 material;
- 1 rig lógico;
- cero warnings del validador del avatar.

## Validador oficial glTF

Se ejecutó `gltf-transform validate` sobre originales y cuantizados.

| Modelo     | Variante   | Errores | Warnings | Infos | Hints |
| ---------- | ---------- | ------: | -------: | ----: | ----: |
| Skeleton   | Original   |       0 |        9 |     1 |    58 |
| Skeleton   | Cuantizado |       0 |        9 |     1 |     0 |
| Cactus     | Original   |       0 |        0 |     0 |     0 |
| Cactus     | Cuantizado |       0 |        0 |     0 |     0 |
| Spaceprobe | Original   |       0 |        0 |     0 |     0 |
| Spaceprobe | Cuantizado |       0 |        0 |     0 |     0 |
| Avatar     | Original   |       0 |      203 |     0 |     0 |
| Avatar     | Cuantizado |       0 |      203 |    67 |     0 |

Los warnings `NODE_SKINNED_MESH_NON_ROOT` ya existen en los originales y mantienen la misma
cantidad. El avatar cuantizado agrega 67 infos `UNUSED_OBJECT` relacionadas con accessors
reescritos; no son errores ni impidieron cargar, animar o validar el contrato modular. Deben
considerarse una desventaja del pipeline actual antes de aplicarlo en lote.

## Evidencia visual

El visor aislado usa el mismo `GLTFLoader` r160 que el mundo actual. Renderiza original y
cuantizado con la misma cámara calculada desde los bounds originales. Los resultados de navegador
quedan en [`browser-results`](./evidence/t-08-2/browser-results/) y el procedimiento reproducible en
[`viewer.html`](./evidence/t-08-2/viewer.html),
[`serve-pilot.mjs`](./evidence/t-08-2/serve-pilot.mjs) y
[`capture-pilot.mjs`](./evidence/t-08-2/capture-pilot.mjs).

| Modelo     | Captura                                                                             | Píxeles distintos | Delta absoluto medio por canal (0–255) | Evaluación                                      |
| ---------- | ----------------------------------------------------------------------------------- | ----------------: | -------------------------------------: | ----------------------------------------------- |
| Skeleton   | [antes/después](./evidence/t-08-2/captures/Skeleton_Warrior-comparison.png)         |            1,69 % |                                 0,0077 | Sin deformación ni degradación visible          |
| Cactus     | [antes/después](./evidence/t-08-2/captures/cactus_3-comparison.png)                 |            3,32 % |                                 0,0410 | Sin degradación visible de geometría o textura  |
| Spaceprobe | [antes/después](./evidence/t-08-2/captures/Spaceprobe-dec-comparison.png)           |            0,57 % |                                 0,0098 | Sin degradación visible de geometría o textura  |
| Avatar     | [antes/después](./evidence/t-08-2/captures/avatar-low-poly-approved-comparison.png) |           10,04 % |                                 0,0518 | Sin deformación, banding ni degradación visible |

Los porcentajes de píxeles incluyen diferencias mínimas de rasterización y antialiasing entre dos
contextos WebGL. El delta medio máximo es `0,0518` sobre 255 (`0,0203 %` del rango por canal), por
lo que se usa como apoyo de la revisión visual y no como métrica perceptual definitiva.

## Repetición

1. Crear `docs/performance/evidence/t-08-2/optimized` y ejecutar los cuatro comandos `quantize`
   anteriores sobre copias de los originales, usando los nombres esperados por `viewer.html`.
2. Ejecutar `node docs/performance/evidence/t-08-2/analyze-pilot.mjs`.
3. Ejecutar `node docs/performance/evidence/t-08-2/serve-pilot.mjs`.
4. En otra terminal, ejecutar `node docs/performance/evidence/t-08-2/capture-pilot.mjs`.
5. Ejecutar `npx --yes @gltf-transform/cli@4.5.1 validate OUTPUT.glb` para cada output.
6. Revisar las cuatro capturas lado a lado, prestando especial atención a skinning, bordes,
   texturas y colores de vértice.

## Limitaciones

- La revisión visual usa una cámara por modelo y Chrome headless con SwiftShader.
- Se inspeccionó visualmente una animación representativa por modelo animado. Todos los clips se
  reprodujeron en smoke test, pero no se capturó individualmente cada clip.
- No se midió rendimiento de render, uso de GPU ni tiempo de carga; esta tarea compara tamaño,
  compatibilidad y calidad.
- No se probaron compresión de texturas, Draco, Meshopt, KTX2, simplificación ni reducción de
  polígonos.

## Conclusión y recomendación

`KHR_mesh_quantization` **sirve solo para determinados tipos de asset**, no como estrategia general
única para los 115 GLB:

- es claramente útil para assets dominados por atributos de vértice, como el avatar: `53,89 %` de
  reducción total y `52,93 %` incremental frente al control, sin degradación visible ni ruptura del
  contrato modular;
- ofrece un beneficio moderado para Skeleton: `18,97 %` total y `12,76 %` incremental, conservando
  las 95 animaciones, aunque duplica definiciones de skin y exige revisar los accessors reescritos;
- es insuficiente para assets dominados por texturas embebidas: `1,30 %` en cactus y `1,50 %` en
  Spaceprobe.

La técnica puede pasar como candidata segmentada para modelos geometry/vertex-heavy. No justifica
aplicación masiva a los 115 modelos sin clasificación previa, y no resuelve el principal peso de
los assets texture-heavy. Esta recomendación no ejecuta ni inicia T-08.3.
