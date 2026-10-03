# Línea base del mundo 3D

## Identificación

| Campo                                      | Valor                                                                              |
| ------------------------------------------ | ---------------------------------------------------------------------------------- |
| Historia / tarea                           | HT-08 / T-08.1 — Medir la línea base del mundo 3D                                  |
| Fecha                                      | 2026-10-02 (America/Buenos_Aires)                                                  |
| Repositorio                                | `https://github.com/2026-P4-FE/2026-PIV-TPI-FE.git`                                |
| Rama de medición                           | `feature/t-08-1-3d-baseline`                                                       |
| Commit medido                              | `cfaac18c77c98cf0fc3c680d9109f822fbe0e71e`                                         |
| Comparación con `origin/develop`           | `0 0`; el commit medido coincide con `origin/develop`                              |
| Sistema operativo                          | Microsoft Windows 11 Pro 10.0.26200, 64 bits                                       |
| CPU                                        | Intel Core i5-10300H @ 2.50 GHz, 4 núcleos / 8 procesadores lógicos                |
| RAM física                                 | 17.008.988.160 bytes (15,84 GiB)                                                   |
| Node global                                | 22.20.0 (no alcanza el mínimo de Angular 22)                                       |
| Node usado para instalar, compilar y medir | 22.22.3                                                                            |
| Package manager                            | npm 10.9.3                                                                         |
| Navegador                                  | Google Chrome 154.0.8037.93, headless                                              |
| Servidor HTTP                              | `nginx:1.27-alpine`, configuración `nginx.conf` del repositorio, puerto local 4200 |
| Viewport del navegador                     | 1.440 × 900 CSS px, device scale factor 1                                          |
| Throttling de red                          | **No throttling**; no se configuró emulación de latencia ni ancho de banda         |
| Throttling de CPU                          | Ninguno                                                                            |
| GPU WebGL observada                        | ANGLE sobre Intel UHD Graphics, Direct3D 11, WebGL 2.0                             |

No existía una carpeta convencional de documentación de performance. Se creó
`docs/performance/`, siguiendo la ubicación propuesta en la tarea. Los datos crudos y las
capturas están en [`evidence/`](./evidence/).

## Preparación y estado inicial

La revisión inicial se hizo en el checkout original sobre `develop`. Ese checkout tenía cuatro
cambios locales anteriores y ajenos a T-08.1. No se descartaron, editaron ni incluyeron. Para no
trabajar sobre `develop` se creó un worktree aislado en el commit exacto y la rama
`feature/t-08-1-3d-baseline`, compatible con las ramas `feature/*` existentes.

Los últimos cinco commits al iniciar fueron:

```text
cfaac ...
01243d ...
8cd821 ...
6777b ...
44927 ...
```

El proyecto expone estos scripts en `package.json`:

```text
ng, start, dev, build, build:prod, test, test:watch, lint, auth,
mock:auth, format, format:check, lint:all, verify, pre-push, prepare
```

No se cambió `package.json`; no se agregó ni actualizó ninguna dependencia; no se ejecutó
`npm audit fix`. El SHA-256 de `package-lock.json` antes y después fue
`E6E1A0558D04B3DEAA7DD1CD72E7AD1BD5C78722C5C830C5868C81CE03F1C368`.

## Arquitectura auditada

- Framework: Angular 22. La feature `roadmap` y la página del mundo se cargan de forma diferida
  mediante Angular Router.
- Motor 3D: Three.js. `package.json` fija 0.186.0, pero el HTML autónomo del mundo importa Three.js
  0.160.0 y `GLTFLoader` desde `unpkg.com` mediante un import map.
- Ruta de aplicación: `/roadmap/student/course/:id`, protegida por autenticación y por los gates
  generales. El parámetro es un `courseCohortId`.
- Página: `src/app/features/roadmap/pages/world-3d-page/world-3d-page.component.ts`.
- Escena embebida: `/assets/roadmap/world-3d/index.html`, servida desde
  `src/assets/roadmap/world-3d/index.html` dentro de un `iframe`.
- Contrato de datos: Angular envía `setSections` por `postMessage`; el mundo responde, entre otros,
  con `tutorialScene`.
- Biomas declarados: Desert, Forest, Sandstone, Snow, Nether y Space. La normalización también
  acepta Jungle como Forest y Lava como Nether.
- Carga de modelos del mundo embebido: `GLTFLoader`, tanto con `loader.load` como con
  `fetch` + `loader.parse`. No se encontró un `FBXLoader` activo en esta escena; los `.fbx`
  permanecen inventariados y no se tocaron.
- Señal de iframe cargado: evento `load`, representado por el contador `loads` del componente.
- Señal de mundo listo: mensaje existente `tutorialScene` con `ready: true`. La escena sólo lo
  emite cuando recibió `setSections`, terminó `rebuildCity`, cargó el jugador y ninguna unidad
  tiene un modelo fallido.
- Señal de mundo utilizable: el mismo mensaje con `ready: true` y `busy: false`. `busy` contempla
  modo distinto de ciudad, modales/transiciones y el panel lateral abierto.
- Lazy loading: sí para rutas Angular y para varios modelos solicitados al construir o usar cada
  parte de la escena. No se encontró un mecanismo declarativo general de lazy loading de assets.
- Precarga: no se encontraron `<link rel="preload">`, un precargador general ni Service Worker.
  La inicialización sí solicita de manera anticipada varios elementos de ciudad, jugador y biomas.
- Caché en memoria: `modelCache`, `gltfCache`, `sharedHatCache`, `weaponCache`,
  `starOrbitCache`, `mixedGltfCache`, `glbPetCache`, `animClipsCache`, `parsedGLTCache` e
  `islandMatsCache`. También aplica la caché HTTP del navegador.
- Herramientas existentes: Vitest para tests unitarios. No hay configuración ni script de
  Playwright, Cypress, Lighthouse o E2E/performance, ni un analizador de assets reutilizable.

### Ubicaciones relevantes

```text
src/assets/roadmap/
├── world-3d/   escena activa embebida, código, modelos y texturas
│   └── Assets/
│       ├── House/{Desert,Forest,Nether,Sandstone,Snow,Space,...}
│       ├── CharacterV2/
│       ├── City/
│       ├── Space/
│       ├── Cosmetics/
│       └── ...
├── world/      assets del mundo hexagonal/legado
└── img/        imágenes de biomas
```

## Inventario físico en disco

Alcance: recorrido recursivo de `src/assets/roadmap`. Los tamaños son bytes reales del filesystem;
1 KiB = 1.024 bytes y 1 MiB = 1.048.576 bytes.

- Total del árbol estático del mundo: **1.049 archivos, 101.512.417 bytes (99.133,220 KiB;
  96,810 MiB)**.
- Archivos de modelo propiamente dichos (`.glb`, `.gltf`, `.fbx`, `.obj`): **482**.
- Los **115 archivos `.glb` pesan en conjunto 53.136.652 bytes (50,675 MiB)**. Este valor
  corresponde exclusivamente a `.glb`: no incluye `.gltf`, `.fbx`, `.obj`, sidecars `.bin`/`.mtl`
  ni texturas.
- Archivos relacionados con modelos incluyendo sidecars (`.bin`, `.mtl`): **739 archivos,
  77.305.523 bytes (75.493,675 KiB; 73,724 MiB)**.
- Texturas/imágenes (`.png`, `.jpg`, `.gif`; no hay `.jpeg`, `.webp` ni `.ktx2`):
  **121 archivos, 23.416.314 bytes (22.867,494 KiB; 22,332 MiB)**.
- Modelos más texturas: **100.721.837 bytes (96,056 MiB)**.
- Promedio de todos los archivos: **96.770,65 bytes**; mínimo: **55 bytes**; máximo:
  **4.863.620 bytes**.
- La planificación indicaba aproximadamente 115 `.glb`. El conteo real combinado es exactamente
  **115**: 98 en `world-3d` y 17 en `world`. No se agregó ni eliminó nada para obtenerlo.

### Por formato

| Extensión | Cantidad |      Bytes |        KiB |    MiB | Promedio (bytes) |    Mínimo |    Máximo |
| --------- | -------: | ---------: | ---------: | -----: | ---------------: | --------: | --------: |
| `.bin`    |      186 |  9.146.540 |  8.932,168 |  8,723 |        49.174,95 |     1.228 |   317.732 |
| `.fbx`    |      110 | 10.981.768 | 10.724,383 | 10,473 |        99.834,25 |    20.268 | 2.382.700 |
| `.gif`    |        4 |  8.037.648 |  7.849,266 |  7,665 |     2.009.412,00 | 1.196.120 | 3.072.204 |
| `.glb`    |      115 | 53.136.652 | 51.891,262 | 50,675 |       462.057,84 |     2.940 | 4.863.620 |
| `.gltf`   |      186 |    464.149 |    453,271 |  0,443 |         2.495,42 |     2.229 |     5.434 |
| `.htm`    |        1 |     12.306 |     12,018 |  0,012 |        12.306,00 |    12.306 |    12.306 |
| `.html`   |        2 |    473.275 |    462,183 |  0,451 |       236.637,50 |   103.764 |   369.511 |
| `.import` |      171 |    181.798 |    177,537 |  0,173 |         1.063,15 |       739 |     1.268 |
| `.jpg`    |        3 |  5.577.130 |  5.446,416 |  5,319 |     1.859.043,33 |   899.022 | 3.703.282 |
| `.js`     |        5 |    113.634 |    110,971 |  0,108 |        22.726,80 |     5.704 |    68.165 |
| `.md`     |        2 |      6.541 |      6,388 |  0,006 |         3.270,50 |     2.751 |     3.790 |
| `.mtl`    |       71 |     13.282 |     12,971 |  0,013 |           187,07 |        98 |       308 |
| `.obj`    |       71 |  3.563.132 |  3.479,621 |  3,398 |        50.184,96 |     1.027 |   189.100 |
| `.png`    |      114 |  9.801.536 |  9.571,812 |  9,347 |        85.978,39 |       862 | 1.540.165 |
| `.txt`    |        2 |      2.260 |      2,207 |  0,002 |         1.130,00 |       706 |     1.554 |
| `.url`    |        6 |        766 |      0,748 |  0,001 |           127,67 |        55 |       185 |

### Veinte archivos más pesados

|   # | Ruta relativa a `src/assets/roadmap`                                                 |     Bytes |   MiB |
| --: | ------------------------------------------------------------------------------------ | --------: | ----: |
|   1 | `world-3d/Assets/CharacterV2/Characters/gltf/Skeleton_Warrior.glb`                   | 4.863.620 | 4,638 |
|   2 | `world-3d/Assets/CharacterV2/Characters/gltf/Skeleton_Rogue.glb`                     | 4.827.024 | 4,603 |
|   3 | `world-3d/Assets/CharacterV2/Characters/gltf/Skeleton_Minion.glb`                    | 4.814.296 | 4,591 |
|   4 | `world-3d/Assets/CharacterV2/Characters/gltf/Skeleton_Mage.glb`                      | 4.761.048 | 4,540 |
|   5 | `world/Hexagon/Assets/gltf/decoration/nature/cactus_3.glb`                           | 3.708.692 | 3,537 |
|   6 | `img/biome_taiga.jpg`                                                                | 3.703.282 | 3,532 |
|   7 | `img/nether_animated.gif`                                                            | 3.072.204 | 2,930 |
|   8 | `world-3d/Assets/CharacterV2/Animations/fbx/Rig_Medium/Rig_Medium_General.fbx`       | 2.382.700 | 2,272 |
|   9 | `img/graveyard_animated.gif`                                                         | 2.367.443 | 2,258 |
|  10 | `world-3d/Assets/Space/Decoration/Spaceprobe-dec.glb`                                | 2.107.760 | 2,010 |
|  11 | `world-3d/Assets/Avatar/avatar-low-poly-approved.glb`                                | 1.916.676 | 1,828 |
|  12 | `world-3d/Assets/Space/Decoration/Blackhole-dec.glb`                                 | 1.892.040 | 1,804 |
|  13 | `world-3d/Assets/Space/Decoration/Comet-dec.glb`                                     | 1.852.412 | 1,767 |
|  14 | `world-3d/Assets/CharacterV2/Animations/fbx/Rig_Medium/Rig_Medium_MovementBasic.fbx` | 1.821.068 | 1,737 |
|  15 | `world-3d/Assets/CharacterV2/contents.png`                                           | 1.540.165 | 1,469 |
|  16 | `world/Hexagon/Assets/gltf/decoration/nature/cactus_1.glb`                           | 1.424.620 | 1,359 |
|  17 | `world/Hexagon/Assets/gltf/decoration/nature/cactus_2.glb`                           | 1.424.620 | 1,359 |
|  18 | `img/desert_animated.gif`                                                            | 1.401.881 | 1,337 |
|  19 | `world-3d/Assets/CharacterV2/Samples/ranger.png`                                     | 1.377.076 | 1,313 |
|  20 | `world-3d/Assets/House/Forest/wooden_garden_house_low_poly.glb`                      | 1.314.228 | 1,253 |

### Distribución por carpeta

| Carpeta    | Archivos |      Bytes |    MiB |
| ---------- | -------: | ---------: | -----: |
| `world-3d` |      843 | 67.943.987 | 64,796 |
| `world`    |      201 | 21.827.500 | 20,816 |
| `img`      |        5 | 11.740.930 | 11,197 |

Dentro de la escena activa `world-3d`, la distribución principal es:

| Carpeta              | Archivos |      Bytes |    MiB |
| -------------------- | -------: | ---------: | -----: |
| `Assets/CharacterV2` |      283 | 43.061.122 | 41,066 |
| `Assets/City`        |      387 |  8.254.335 |  7,872 |
| `Assets/Space`       |       17 |  7.787.680 |  7,427 |
| `Assets/House`       |       13 |  3.654.260 |  3,485 |
| `Assets/Avatar`      |        2 |  1.919.427 |  1,831 |
| `Assets/Cosmetics`   |      120 |  1.404.686 |  1,340 |
| `Assets/Structures`  |        4 |    674.808 |  0,644 |
| raíz de `world-3d`   |        8 |    647.920 |  0,618 |
| `Assets/Vehicles`    |        4 |    400.921 |  0,382 |
| `Assets/Pets`        |        4 |    114.012 |  0,109 |
| `Assets/Decoration`  |        1 |     24.816 |  0,024 |

Las carpetas de casas por bioma ocupan: Desert 171.680 bytes, Forest 1.330.212,
Nether 140.188, Sandstone 885.520, Snow 274.636 y Space 98.388. `House` también contiene
Podium (337.984) y Shop (415.652).

## Instalación y build de producción

Comandos previstos y ejecutados:

```powershell
npm run auth
npm run build:prod
```

Se eligieron porque son los scripts oficiales del repositorio. `npm run auth` terminó correctamente
y la instalación local agregó 600 paquetes. npm informó 5 vulnerabilidades (1 baja, 1 moderada,
1 alta y 2 críticas); no se aplicó ninguna corrección por estar fuera del alcance.

La primera invocación de build con el Node global falló en 0,924 s antes de compilar: Angular 22
requiere como mínimo Node 22.22.3 y el global era 22.20.0. Se repitió con el Node 22.22.3 ya
disponible en la caché local, sin modificar el proyecto.

Resultado del primer build válido:

- comando lógico: `npm run build:prod` (`ng build --configuration=production`);
- exit code: 0;
- duración de pared: **122,775 s**;
- salida: `dist/app/browser`;
- 1.193 archivos, **117.202.279 bytes (111,773 MiB)**;
- bundle inicial: 816,98 kB sin comprimir; transferencia estimada por Angular: 219,52 kB;
- errores: 0;
- warnings: 31, todos por budgets de estilos de componente de 2 kB. El warning directamente
  relacionado con esta tarea es `world-3d-page.component.ts`: 2,47 kB, 470 bytes sobre el budget.
  También hay warnings preexistentes en otras páginas de roadmap y otras features;
- una repetición sin progreso visual validó exit code 0 en 84,894 s (Angular informó 75,019 s).

El árbol `src/assets/roadmap` se copió al build con **1.049 archivos y 101.512.417 bytes**.
La comparación archivo por archivo y por SHA-256 encontró: 0 faltantes, 0 extras, 0 diferencias
de tamaño y 0 diferencias de contenido. Por lo tanto, el tamaño físico de los assets y el tamaño
de esos mismos assets dentro del build no difieren; el tamaño total del build sí incluye la app.

El `Dockerfile` existente no pudo reconstruirse de cero: al usar el `.npmrc` del repositorio falló
con 401 por falta de token; al montar el `userconfig` local falló con 403 porque el token no tiene
los scopes esperados por GitHub Packages. No se cambiaron credenciales ni configuración. Para la
medición se montó el build válido, en modo sólo lectura, en `nginx:1.27-alpine` usando exactamente
el `nginx.conf` del repositorio:

```powershell
docker run --rm -d --name t08-1-baseline-server -p 4200:4200 `
  --mount type=bind,source=<dist/app/browser>,target=/usr/share/nginx/html,readonly `
  --mount type=bind,source=<repo/nginx.conf>,target=/etc/nginx/conf.d/default.conf,readonly `
  nginx:1.27-alpine
```

`/healthz` y `/assets/roadmap/world-3d/index.html` respondieron 200.

## Metodología de carga

No había Playwright, Cypress ni Lighthouse para reutilizar. Se usó Chrome DevTools Protocol desde
Node 22, sin instalar dependencias y sin modificar código productivo. La ruta medida fue:

```text
http://127.0.0.1:4200/assets/roadmap/world-3d/index.html
```

La ruta Angular `/roadmap/student/course/:id` necesita sesión, backend y un curso/cohorte real.
Como no había un curso disponible para esta línea base, se midió directamente la escena y se la
alimentó por su contrato público existente `setSections`, con una sección vacía y determinista por
cada uno de los seis biomas. Así se aíslan la descarga, construcción y disponibilidad del mundo
3D; no se incluyen en estos tiempos el shell Angular, login ni requests del backend.

Por lo tanto, todos los tiempos de esta sección corresponden exclusivamente a **la escena/mundo
3D bajo este escenario de prueba**. No representan el tiempo total de carga de la aplicación: no
incluyen login, Angular shell, resolución de guards, backend ni API.

### Condiciones reproducibles del navegador y la red

- Chrome 154.0.8037.93 se ejecutó con `--headless=new`, viewport 1.440 × 900, device scale factor 1,
  WebGL habilitado y sin throttling de CPU.
- La red se midió con **No throttling**. No se usaron `Network.emulateNetworkConditions`, presets
  Fast/Slow 3G ni latencia artificial. Los assets locales viajaron por loopback hacia Nginx; los
  imports de Three.js desde `unpkg.com` usaron las condiciones reales de red del equipo.
- El artefacto `dist/app/browser` fue servido por `nginx:1.27-alpine` en
  `http://127.0.0.1:4200`, montado en modo sólo lectura y usando el `nginx.conf` del repositorio.
- La automatización se ejecutó con Node 22.22.3 y Chrome DevTools Protocol 1.3. No se agregó una
  dependencia de automatización al proyecto.
- La carga fría usó cinco procesos de Chrome, cinco perfiles temporales independientes y
  `Network.setCacheDisabled({cacheDisabled:true})`. Cada corrida comenzó en `about:blank`, limpió
  local/session storage y navegó a la escena con un identificador de corrida en el query string.
  No se reutilizó la caché HTTP entre corridas frías.
- La carga caliente usó un único proceso y perfil persistente. Primero se hizo una navegación de
  cebado que no integra los cinco resultados. Después se ejecutaron cinco navegaciones con
  `Network.setCacheDisabled({cacheDisabled:false})`, conservando la caché HTTP del perfil. Antes de
  cada navegación se limpiaron únicamente `local_storage` y `session_storage` mediante
  `Storage.clearDataForOrigin`; **no** se limpió disk cache, memory cache ni caché HTTP.
- Todas las corridas enviaron el mismo payload por el contrato existente `setSections`: seis
  secciones vacías y deterministas, una para Desert, Forest, Sandstone, Snow, Nether y Space.

Definiciones:

- **fría**: cinco procesos/perfiles independientes, caché deshabilitada con
  `Network.setCacheDisabled=true`;
- **caliente**: un perfil persistente, una navegación de cebado no contabilizada y cinco
  navegaciones con caché habilitada; se limpió local/session storage antes de cada navegación para
  conservar el mismo mapa;
- **visible**: primer canvas visible con dimensiones distintas de cero;
- **listo**: primer `tutorialScene` existente con `ready=true`;
- **utilizable**: tiempo en milisegundos desde el `Performance.timeOrigin` de la navegación hasta
  la recepción del **primer** mensaje existente `tutorialScene` que cumple simultáneamente
  `ready === true` y `busy === false`. El listener, instalado antes de navegar, registra en ese
  instante `performance.now()`; ése es el valor informado, sin restarle DCL ni `Load`;
- **bytes transferidos CDP**: suma de `Network.loadingFinished.encodedDataLength`, incluyendo
  encabezados y navegación;
- **tamaño lógico de recursos**: suma de `decodedBodySize` del Resource Timing. La tabla muestra
  subrecursos; el HTML de navegación agrega 369.511 bytes lógicos en todas las corridas.

El JSON crudo con requests, tiempos, estados, caché y consola está en
[`browser-baseline.json`](./evidence/browser-baseline.json).

La condición no fue agregada para esta medición: es parte del contrato productivo del mundo.
Internamente, `ready` exige que la escena haya recibido `setSections`, que el `rebuildCity` vigente
haya terminado, que el jugador haya cargado y que ninguna unidad figure en
`tutorialFailedAssets`. `busy` debe ser falso: modo `city`, sin modal ni transición activa y panel
lateral colapsado. En estas diez corridas el primer mensaje `ready=true` ya tenía `busy=false`, por
eso “Listo” y “Utilizable” coinciden. Para T-08.5 debe conservarse exactamente esta condición y el
mismo origen temporal.

## Resumen de baseline — mediana como valor principal

La mediana es el valor representativo principal; promedio y rango se conservan para mostrar la
dispersión completa. En especial, no se descartó la corrida fría de 91.905,7 ms.

| Escenario | Utilizable, mediana |    Promedio |      Mínimo |      Máximo | Requests, mediana | Transferidos, mediana |
| --------- | ------------------: | ----------: | ----------: | ----------: | ----------------: | --------------------: |
| Frío      |     **41.656,6 ms** | 48.771,2 ms | 29.466,2 ms | 91.905,7 ms |           **203** |  **13.894.621 bytes** |
| Caliente  |      **7.528,9 ms** |  7.750,8 ms |  5.131,0 ms | 12.000,8 ms |           **203** |     **100.506 bytes** |

Estos valores resumen la escena 3D alimentada con el payload determinista indicado; no resumen la
carga end-to-end de la aplicación Angular.

### Cinco cargas frías

| Corrida | DCL (ms) | Load (ms) | Visible (ms) | Listo/utilizable (ms) | Requests | Requests modelos | Transferidos CDP (bytes) | Subrecursos lógicos (bytes) | Request más lento        |
| ------- | -------: | --------: | -----------: | --------------------: | -------: | ---------------: | -----------------------: | --------------------------: | ------------------------ |
| 1       |  1.833,3 |   1.953,2 |        1.855 |              41.656,6 |      203 |               32 |               13.894.531 |                  13.515.251 | Blackhole, 5.335,4 ms    |
| 2       |  4.366,5 |   4.855,0 |        8.245 |              35.402,5 |      187 |               33 |               13.986.282 |                  13.607.319 | Blackhole, 4.157,4 ms    |
| 3       |  2.258,8 |   2.609,8 |        4.710 |              91.905,7 |      190 |               33 |               14.022.969 |                  13.642.671 | casa Forest, 15.290,2 ms |
| 4       |  2.215,7 |   2.379,0 |        2.126 |              29.466,2 |      203 |               32 |               13.894.536 |                  13.515.251 | asteroids, 2.654,9 ms    |
| 5       |  3.205,1 |   3.740,2 |        5.304 |              45.425,1 |      203 |               32 |               13.894.621 |                  13.515.251 | planter, 4.478,6 ms      |

Totales de las cinco: **986 requests**, 162 requests de modelos y **69.692.939 bytes**
transferidos según CDP.

| Métrica                         | Mediana (principal) |     Promedio |     Mínimo |     Máximo |
| ------------------------------- | ------------------: | -----------: | ---------: | ---------: |
| DOMContentLoaded (ms)           |         **2.258,8** |      2.775,9 |    1.833,3 |    4.366,5 |
| Load (ms)                       |         **2.609,8** |      3.107,4 |    1.953,2 |    4.855,0 |
| Canvas visible (ms)             |           **4.710** |        4.448 |      1.855 |      8.245 |
| Mundo listo/utilizable (ms)     |        **41.656,6** |     48.771,2 |   29.466,2 |   91.905,7 |
| Requests                        |             **203** |        197,2 |        187 |        203 |
| Requests de modelos             |              **32** |         32,4 |         32 |         33 |
| Bytes transferidos CDP          |      **13.894.621** | 13.938.587,8 | 13.894.531 | 14.022.969 |
| Subrecursos lógicos (bytes)     |      **13.515.251** | 13.559.148,6 | 13.515.251 | 13.642.671 |
| Recursos lógicos + HTML (bytes) |      **13.884.762** | 13.928.659,6 | 13.884.762 | 14.012.182 |

### Cinco cargas calientes

| Corrida | DCL (ms) | Load (ms) | Visible (ms) | Listo/utilizable (ms) | Requests | Requests modelos | Transferidos CDP (bytes) | Subrecursos lógicos (bytes) | Request más lento    |
| ------- | -------: | --------: | -----------: | --------------------: | -------: | ---------------: | -----------------------: | --------------------------: | -------------------- |
| 1       |  1.107,2 |   1.115,9 |        1.265 |              12.000,8 |      187 |               33 |                  100.506 |                  13.619.831 | Comet, 1.121,6 ms    |
| 2       |  1.075,9 |   1.084,7 |          341 |               8.859,5 |      203 |               32 |                  100.506 |                  13.527.763 | HTML, 932,1 ms       |
| 3       |  1.882,9 |   1.892,1 |          445 |               7.528,9 |      203 |               32 |                  100.506 |                  13.527.763 | HTML, 1.611,1 ms     |
| 4       |    340,0 |     347,9 |          206 |               5.233,6 |      203 |               32 |                  100.506 |                  13.527.763 | Spaceprobe, 478,4 ms |
| 5       |    490,2 |     500,0 |          273 |               5.131,0 |      203 |               32 |                  100.506 |                  13.527.763 | HTML, 342,6 ms       |

Totales de las cinco: **999 requests**, 161 requests de modelos y **502.530 bytes**
transferidos según CDP. Resource Timing informó transferencia 0 para los subrecursos cacheados;
CDP conserva 100.506 bytes por corrida correspondientes a la navegación HTML.

| Métrica                         | Mediana (principal) |     Promedio |     Mínimo |     Máximo |
| ------------------------------- | ------------------: | -----------: | ---------: | ---------: |
| DOMContentLoaded (ms)           |         **1.075,9** |        979,2 |      340,0 |    1.882,9 |
| Load (ms)                       |         **1.084,7** |        988,1 |      347,9 |    1.892,1 |
| Canvas visible (ms)             |             **341** |          506 |        206 |      1.265 |
| Mundo listo/utilizable (ms)     |         **7.528,9** |      7.750,8 |    5.131,0 |   12.000,8 |
| Requests                        |             **203** |        199,8 |        187 |        203 |
| Requests de modelos             |              **32** |         32,2 |         32 |         33 |
| Bytes transferidos CDP          |         **100.506** |      100.506 |    100.506 |    100.506 |
| Subrecursos lógicos (bytes)     |      **13.527.763** | 13.546.176,6 | 13.527.763 | 13.619.831 |
| Recursos lógicos + HTML (bytes) |      **13.897.274** | 13.915.687,6 | 13.897.274 | 13.989.342 |

### Red y consola en las diez cargas

- Errores HTTP: **0**.
- Requests fallidos no cancelados: **0**.
- Modelos con error: **0**.
- Excepciones JavaScript: **0**.
- Cada corrida registró dos mensajes preexistentes: un `error` de solapamiento del “billboard de
  racha” con otro collider y un `warning` de intersección entre trofeo y podio.
- La variación 187–203 requests y 32–33 requests de modelos se conserva como resultado observado;
  no se normalizó ni descartó ninguna corrida.

## Verificación visual por bioma

Cada bioma se abrió por separado con caché deshabilitada y una única sección. En los seis casos el
mundo emitió `ready=true, busy=false`, no hubo errores HTTP, fallos de red, modelos fallidos ni
excepciones. Las cinco entradas de consola por corrida son auditorías de colliders preexistentes:
billboard de racha, trampilla, macetas/tienda y trofeo/podio.

| Bioma     | Utilizable (ms) | Estado visual                                                                | Red       | Evidencia                                               |
| --------- | --------------: | ---------------------------------------------------------------------------- | --------- | ------------------------------------------------------- |
| Desert    |         9.492,3 | Casa y vegetación desértica visibles; sin modelo/textura faltante observable | 0 errores | [`biome-desert.png`](./evidence/biome-desert.png)       |
| Forest    |         9.675,5 | Casa y jardín visibles; sin modelo/textura faltante observable               | 0 errores | [`biome-forest.png`](./evidence/biome-forest.png)       |
| Sandstone |         6.411,0 | Portal de arenisca visible; sin modelo/textura faltante observable           | 0 errores | [`biome-sandstone.png`](./evidence/biome-sandstone.png) |
| Snow      |        10.352,2 | Iglú/nieve visibles; sin modelo/textura faltante observable                  | 0 errores | [`biome-snow.png`](./evidence/biome-snow.png)           |
| Nether    |         5.635,6 | Portal Nether y emisión visibles; sin modelo/textura faltante observable     | 0 errores | [`biome-nether.png`](./evidence/biome-nether.png)       |
| Space     |         7.311,0 | Sonda/terreno espacial visibles; sin modelo/textura faltante observable      | 0 errores | [`biome-space.png`](./evidence/biome-space.png)         |

Problema visual preexistente común: desde la cámara inicial el toldo del mercado tapa buena parte
del primer plano. En las capturas generales, un cartel translúcido de gran tamaño también cruza la
parte superior/central de la vista. No se corrigió. Evidencias generales:
[`cold-1-all-biomes.png`](./evidence/cold-1-all-biomes.png) y
[`warm-1-all-biomes.png`](./evidence/warm-1-all-biomes.png).

## Separación de tamaños

| Concepto                                   |                                  Resultado |
| ------------------------------------------ | -----------------------------------------: |
| Tamaño físico de `src/assets/roadmap`      |                          101.512.417 bytes |
| Peso acumulado exclusivo de los 115 `.glb` |              53.136.652 bytes (50,675 MiB) |
| Esos assets copiados al build              |   101.512.417 bytes, idénticos por SHA-256 |
| Build completo `dist/app/browser`          |                          117.202.279 bytes |
| Transferencia fría por corrida             |            13.894.531–14.022.969 bytes CDP |
| Transferencia caliente por corrida         |                          100.506 bytes CDP |
| Tamaño lógico utilizado por la escena      | aproximadamente 13,88–14,01 MB por corrida |

Los conceptos no son intercambiables: el árbol físico contiene assets que una visita no solicita,
el build agrega bundles de la aplicación y la transferencia HTTP depende de la selección de
recursos, gzip y caché.

## Limitaciones

1. Se midió Chrome headless sobre la GPU integrada Intel. Una sesión visible, otra GPU o carga del
   sistema distinta puede cambiar especialmente el tiempo de reconstrucción WebGL.
2. La dispersión fría es alta (29,5–91,9 s hasta utilizable); se conservan las cinco muestras y su
   mediana. La tercera corrida fría es un valor observado, no descartado.
3. La ruta Angular completa no pudo medirse sin sesión/backend/curso real. La escena estática usó el
   mismo contrato `setSections`, pero los tiempos no incluyen login, shell Angular ni API.
4. Las seis secciones usadas no tienen actividades. Se mide la ciudad y los modelos principales de
   los seis biomas, no todas las islas/desafíos posibles de un curso productivo.
5. Three.js y sus addons se descargan desde `unpkg.com`; en frío, la red externa forma parte de la
   medición actual.
6. “Visible” sólo confirma canvas visible y dimensionado. “Utilizable” sí usa la señal semántica
   existente de la propia escena.
7. Las capturas se toman desde la cámara inicial; el toldo y el cartel limitan la inspección visual
   de zonas que quedan detrás. No se detectaron faltantes mediante red o la señal `ready`.
8. El build Docker completo queda bloqueado por scopes del token de GitHub Packages. La app servida
   usa el artefacto local de producción y el Nginx exacto del repositorio.

## Candidatos de muestra para T-08.2

Esto no constituye una decisión de compresión ni ejecuta T-08.2. Por tamaño, variedad y presencia
en la escena, una muestra inicial para evaluar posteriormente podría incluir:

- `Skeleton_Warrior.glb` (4.863.620 bytes), como representante de los cuatro esqueletos grandes;
- `cactus_3.glb` (3.708.692 bytes), representante del árbol `world`/hexagonal;
- `Spaceprobe-dec.glb` o `Blackhole-dec.glb` (2.107.760 / 1.892.040 bytes), cargados por Space;
- `avatar-low-poly-approved.glb` (1.916.676 bytes), por su rol transversal como jugador;
- `wooden_garden_house_low_poly.glb` (1.314.228 bytes), por ser el objetivo Forest y haber sido el
  request más lento de la corrida fría 3;
- una familia glTF + BIN de CharacterV2, para que la muestra no cubra sólo GLB autocontenido.

Las imágenes grandes (`biome_taiga.jpg` y GIF animados) pueden evaluarse como una muestra separada
de texturas/medios si el alcance posterior lo contempla. No se recomienda todavía un formato ni
una técnica concreta.

## Cómo repetir la medición

1. Checkout del commit indicado en una rama de trabajo y confirmar `git status` limpio.
2. Usar Node >=22.22.3 y npm 10.9.3. Ejecutar `npm run auth` y luego `npm run build:prod`; no
   actualizar dependencias ni regenerar el lockfile.
3. Registrar duración y medir recursivamente `dist/app/browser`. Comparar
   `src/assets/roadmap` con `dist/app/browser/assets/roadmap` por ruta, tamaño y SHA-256.
4. Servir `dist/app/browser` con `nginx:1.27-alpine` y el `nginx.conf` del repositorio, como se
   muestra arriba. Verificar `/healthz` y la URL de la escena.
5. En Chrome DevTools, Network:
   - activar “Disable cache” para cada una de cinco ventanas con perfiles independientes;
   - conservar el log, recargar, enviar el payload determinista por el `postMessage setSections`
     existente y esperar `tutorialScene {ready:true,busy:false}`;
   - exportar o registrar DCL, Load, cantidad, transferidos, recursos, 4xx/5xx y fallos;
   - para caliente, usar un perfil persistente, hacer una recarga de cebado no contabilizada,
     desactivar “Disable cache” y repetir cinco veces, limpiando sólo local/session storage.
6. En Console conservar errores y warnings. No limpiar la consola entre la navegación y
   `ready=true`.
7. Repetir con una sola sección para cada valor: Desert, Forest, Sandstone, Snow, Nether y Space;
   capturar la vista una vez que `ready=true` y `busy=false`.
8. Calcular mínimo, máximo, promedio y mediana sin quitar outliers. Mantener diferenciados bytes en
   disco, build, transferencia CDP y tamaño lógico decodificado.

## Control de alcance

Durante T-08.1 no se comprimió, convirtió, reemplazó ni eliminó ningún asset; no se retiraron FBX;
no se aplicó ninguna optimización; no se modificó código productivo; no se agregó ninguna
dependencia; no se hizo commit, push ni PR. Los únicos archivos nuevos son este documento, el JSON
de evidencia y las ocho capturas PNG.
