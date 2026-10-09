# 3D world baseline

## Identification

| Field                                    | Value                                                               |
| ---------------------------------------- | ------------------------------------------------------------------- |
| Story / task                             | HT-08 / T-08.1 — Measure the 3D world baseline                      |
| Date                                     | 2026-10-02 (America/Buenos_Aires)                                   |
| Repository                               | `https://github.com/2026-P4-FE/2026-PIV-TPI-FE.git`                 |
| Measurement branch                       | `feature/t-08-1-3d-baseline`                                        |
| Measured commit                          | `cfaac18c77c98cf0fc3c680d9109f822fbe0e71e`                          |
| Comparison with `origin/develop`         | `0 0`; the measured commit matches `origin/develop`                 |
| Operating system                         | Microsoft Windows 11 Pro 10.0.26200, 64-bit                         |
| CPU                                      | Intel Core i5-10300H @ 2.50 GHz, 4 cores / 8 logical processors     |
| Physical RAM                             | 17.008.988.160 bytes (15,84 GiB)                                    |
| Global Node                              | 22.20.0 (below the Angular 22 minimum)                              |
| Node used to install, build, and measure | 22.22.3                                                             |
| Package manager                          | npm 10.9.3                                                          |
| Browser                                  | Google Chrome 154.0.8037.93, headless                               |
| HTTP server                              | `nginx:1.27-alpine`, repository `nginx.conf`, local port 4200       |
| Browser viewport                         | 1.440 × 900 CSS px, device scale factor 1                           |
| Network throttling                       | **No throttling**; no latency or bandwidth emulation was configured |
| CPU throttling                           | None                                                                |
| Observed WebGL GPU                       | ANGLE on Intel UHD Graphics, Direct3D 11, WebGL 2.0                 |

There was no conventional performance documentation directory. `docs/performance/` was created
following the location proposed in the task. Measurement data and screenshots are available in
[`evidence/`](./evidence/).

## Preparation and initial state

The initial review was performed in the original checkout on `develop`. That checkout contained
four pre-existing local changes unrelated to T-08.1. They were not discarded, edited, or included.
To avoid working on `develop`, an isolated worktree was created at the exact commit on the
`feature/t-08-1-3d-baseline` branch, consistently with the existing `feature/*` branches.

The latest five commits at the start were:

```text
cfaac ...
01243d ...
8cd821 ...
6777b ...
44927 ...
```

The project exposes these scripts in `package.json`:

```text
ng, start, dev, build, build:prod, test, test:watch, lint, auth,
mock:auth, format, format:check, lint:all, verify, pre-push, prepare
```

`package.json` was not changed; no dependencies were added or updated; `npm audit fix` was not
executed. The SHA-256 of `package-lock.json` before and after was
`E6E1A0558D04B3DEAA7DD1CD72E7AD1BD5C78722C5C830C5868C81CE03F1C368`.

## Audited architecture

- Framework: Angular 22. The `roadmap` feature and the world page are lazy-loaded through Angular
  Router.
- 3D engine: Three.js. `package.json` pins 0.186.0, but the standalone world HTML imports Three.js
  0.160.0 and `GLTFLoader` from `unpkg.com` through an import map.
- Application route: `/roadmap/student/course/:id`, protected by authentication and the general
  gates. The parameter is a `courseCohortId`.
- Page: `src/app/features/roadmap/pages/world-3d-page/world-3d-page.component.ts`.
- Embedded scene: `/assets/roadmap/world-3d/index.html`, served from
  `src/assets/roadmap/world-3d/index.html` inside an `iframe`.
- Data contract: Angular sends `setSections` through `postMessage`; the world responds with
  `tutorialScene`, among other messages.
- Declared biomes: Desert, Forest, Sandstone, Snow, Nether, and Space. Normalization also maps
  Jungle to Forest and Lava to Nether.
- Embedded-world model loading: `GLTFLoader`, both through `loader.load` and
  `fetch` + `loader.parse`. No active `FBXLoader` was found in this scene; `.fbx` files remain
  inventoried and were not modified.
- Iframe loaded signal: the `load` event, represented by the component's `loads` counter.
- World ready signal: the existing `tutorialScene` message with `ready: true`. The scene emits it
  only after receiving `setSections`, completing `rebuildCity`, loading the player, and confirming
  that no unit has a failed model.
- World usable signal: the same message with `ready: true` and `busy: false`. `busy` covers a mode
  other than city, modals/transitions, and an open side panel.
- Lazy loading: used for Angular routes and several models requested when each part of the scene is
  built or used. No general declarative asset lazy-loading mechanism was found.
- Preloading: no `<link rel="preload">`, general preloader, or Service Worker was found.
  Initialization does request several city, player, and biome elements in advance.
- In-memory caches: `modelCache`, `gltfCache`, `sharedHatCache`, `weaponCache`,
  `starOrbitCache`, `mixedGltfCache`, `glbPetCache`, `animClipsCache`, `parsedGLTCache` e
  `islandMatsCache`. The browser HTTP cache also applies.
- Existing tooling: Vitest for unit tests. There is no Playwright, Cypress, Lighthouse, or
  E2E/performance configuration or script, and no reusable asset analyzer.

### Relevant locations

```text
src/assets/roadmap/
├── world-3d/   active embedded scene, code, models, and textures
│   └── Assets/
│       ├── House/{Desert,Forest,Nether,Sandstone,Snow,Space,...}
│       ├── CharacterV2/
│       ├── City/
│       ├── Space/
│       ├── Cosmetics/
│       └── ...
├── world/      hexagonal/legacy world assets
└── img/        biome images
```

## Physical on-disk inventory

Scope: recursive traversal of `src/assets/roadmap`. Sizes are actual filesystem bytes;
1 KiB = 1.024 bytes and 1 MiB = 1.048.576 bytes.

- Total static world tree: **1.049 files, 101.512.417 bytes (99.133,220 KiB;
  96,810 MiB)**.
- Model files themselves (`.glb`, `.gltf`, `.fbx`, `.obj`): **482**.
- The **115 `.glb` files have a combined size of 53.136.652 bytes (50,675 MiB)**. This value
  covers `.glb` files only: it excludes `.gltf`, `.fbx`, `.obj`, `.bin`/`.mtl` sidecars, and
  textures.
- Model-related files including sidecars (`.bin`, `.mtl`): **739 files,
  77.305.523 bytes (75.493,675 KiB; 73,724 MiB)**.
- Textures/images (`.png`, `.jpg`, `.gif`; no `.jpeg`, `.webp`, or `.ktx2` files):
  **121 files, 23.416.314 bytes (22.867,494 KiB; 22,332 MiB)**.
- Models plus textures: **100.721.837 bytes (96,056 MiB)**.
- Average across all files: **96.770,65 bytes**; minimum: **55 bytes**; maximum:
  **4.863.620 bytes**.
- Planning indicated approximately 115 `.glb` files. The actual combined count is exactly
  **115**: 98 in `world-3d` and 17 in `world`. Nothing was added or removed to obtain this count.

### By format

| Extension | Count |      Bytes |        KiB |    MiB | Average (bytes) |   Minimum |   Maximum |
| --------- | ----: | ---------: | ---------: | -----: | --------------: | --------: | --------: |
| `.bin`    |   186 |  9.146.540 |  8.932,168 |  8,723 |       49.174,95 |     1.228 |   317.732 |
| `.fbx`    |   110 | 10.981.768 | 10.724,383 | 10,473 |       99.834,25 |    20.268 | 2.382.700 |
| `.gif`    |     4 |  8.037.648 |  7.849,266 |  7,665 |    2.009.412,00 | 1.196.120 | 3.072.204 |
| `.glb`    |   115 | 53.136.652 | 51.891,262 | 50,675 |      462.057,84 |     2.940 | 4.863.620 |
| `.gltf`   |   186 |    464.149 |    453,271 |  0,443 |        2.495,42 |     2.229 |     5.434 |
| `.htm`    |     1 |     12.306 |     12,018 |  0,012 |       12.306,00 |    12.306 |    12.306 |
| `.html`   |     2 |    473.275 |    462,183 |  0,451 |      236.637,50 |   103.764 |   369.511 |
| `.import` |   171 |    181.798 |    177,537 |  0,173 |        1.063,15 |       739 |     1.268 |
| `.jpg`    |     3 |  5.577.130 |  5.446,416 |  5,319 |    1.859.043,33 |   899.022 | 3.703.282 |
| `.js`     |     5 |    113.634 |    110,971 |  0,108 |       22.726,80 |     5.704 |    68.165 |
| `.md`     |     2 |      6.541 |      6,388 |  0,006 |        3.270,50 |     2.751 |     3.790 |
| `.mtl`    |    71 |     13.282 |     12,971 |  0,013 |          187,07 |        98 |       308 |
| `.obj`    |    71 |  3.563.132 |  3.479,621 |  3,398 |       50.184,96 |     1.027 |   189.100 |
| `.png`    |   114 |  9.801.536 |  9.571,812 |  9,347 |       85.978,39 |       862 | 1.540.165 |
| `.txt`    |     2 |      2.260 |      2,207 |  0,002 |        1.130,00 |       706 |     1.554 |
| `.url`    |     6 |        766 |      0,748 |  0,001 |          127,67 |        55 |       185 |

### Twenty largest files

|   # | Path relative to `src/assets/roadmap`                                                |     Bytes |   MiB |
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

### Distribution by directory

| Directory  | Files |      Bytes |    MiB |
| ---------- | ----: | ---------: | -----: |
| `world-3d` |   843 | 67.943.987 | 64,796 |
| `world`    |   201 | 21.827.500 | 20,816 |
| `img`      |     5 | 11.740.930 | 11,197 |

Within the active `world-3d` scene, the main distribution is:

| Directory            | Files |      Bytes |    MiB |
| -------------------- | ----: | ---------: | -----: |
| `Assets/CharacterV2` |   283 | 43.061.122 | 41,066 |
| `Assets/City`        |   387 |  8.254.335 |  7,872 |
| `Assets/Space`       |    17 |  7.787.680 |  7,427 |
| `Assets/House`       |    13 |  3.654.260 |  3,485 |
| `Assets/Avatar`      |     2 |  1.919.427 |  1,831 |
| `Assets/Cosmetics`   |   120 |  1.404.686 |  1,340 |
| `Assets/Structures`  |     4 |    674.808 |  0,644 |
| `world-3d` root      |     8 |    647.920 |  0,618 |
| `Assets/Vehicles`    |     4 |    400.921 |  0,382 |
| `Assets/Pets`        |     4 |    114.012 |  0,109 |
| `Assets/Decoration`  |     1 |     24.816 |  0,024 |

The biome house directories occupy: Desert 171.680 bytes, Forest 1.330.212,
Nether 140.188, Sandstone 885.520, Snow 274.636, and Space 98.388. `House` also contains
Podium (337.984) and Shop (415.652).

## Installation and production build

Planned and executed commands:

```powershell
npm run auth
npm run build:prod
```

They were selected because they are the repository's official scripts. `npm run auth` completed
successfully, and the local installation added 600 packages. npm reported 5 vulnerabilities
(1 low, 1 moderate, 1 high, and 2 critical); no fixes were applied because they were out of scope.

The first build invocation with the global Node version failed after 0,924 s before compilation:
Angular 22 requires at least Node 22.22.3, while the global version was 22.20.0. It was repeated
with Node 22.22.3, already available in the local cache, without modifying the project.

Result of the first valid build:

- logical command: `npm run build:prod` (`ng build --configuration=production`);
- exit code: 0;
- wall-clock duration: **122,775 s**;
- output: `dist/app/browser`;
- 1.193 files, **117.202.279 bytes (111,773 MiB)**;
- initial bundle: 816,98 kB uncompressed; Angular estimated transfer size: 219,52 kB;
- errors: 0;
- warnings: 31, all caused by the 2 kB component style budgets. The warning directly related to
  this task is `world-3d-page.component.ts`: 2,47 kB, 470 bytes over budget. Pre-existing warnings
  also occur in other roadmap pages and features;
- a repeated run without visual progress confirmed exit code 0 in 84,894 s (Angular reported
  75,019 s).

The `src/assets/roadmap` tree was copied into the build with **1.049 files and 101.512.417 bytes**.
The file-by-file SHA-256 comparison found: 0 missing files, 0 extra files, 0 size differences, and
0 content differences. Therefore, the physical size of the assets matches the size of those same
assets in the build; the total build size also includes the application.

The existing `Dockerfile` could not rebuild from scratch: using the repository `.npmrc` failed
with 401 because no token was available; mounting the local `userconfig` failed with 403 because
the token did not have the scopes expected by GitHub Packages. Credentials and configuration were
not changed. For measurement, the valid build was mounted read-only in `nginx:1.27-alpine`, using
the repository's exact `nginx.conf`:

```powershell
docker run --rm -d --name t08-1-baseline-server -p 4200:4200 `
  --mount type=bind,source=<dist/app/browser>,target=/usr/share/nginx/html,readonly `
  --mount type=bind,source=<repo/nginx.conf>,target=/etc/nginx/conf.d/default.conf,readonly `
  nginx:1.27-alpine
```

`/healthz` and `/assets/roadmap/world-3d/index.html` returned 200.

## Loading methodology

There was no Playwright, Cypress, or Lighthouse setup to reuse. Chrome DevTools Protocol was used
from Node 22 without installing dependencies or modifying production code. The measured route was:

```text
http://127.0.0.1:4200/assets/roadmap/world-3d/index.html
```

The Angular route `/roadmap/student/course/:id` requires a session, backend, and real course/cohort.
Because no course was available for this baseline, the scene was measured directly and supplied
through its existing public `setSections` contract, using one deterministic empty section for each
of the six biomes. This isolates 3D-world download, construction, and availability; these timings
do not include the Angular shell, login, or backend requests.

Therefore, all timings in this section apply exclusively to **the 3D scene/world under this test
scenario**. They do not represent total application loading time: login, the Angular shell, guard
resolution, backend, and API are excluded.

### Reproducible browser and network conditions

- Chrome 154.0.8037.93 ran with `--headless=new`, a 1.440 × 900 viewport, device scale factor 1,
  WebGL enabled, and no CPU throttling.
- The network was measured with **No throttling**. `Network.emulateNetworkConditions`, Fast/Slow
  3G presets, and artificial latency were not used. Local assets traveled over loopback to Nginx;
  Three.js imports from `unpkg.com` used the machine's actual network conditions.
- The `dist/app/browser` artifact was served by `nginx:1.27-alpine` at
  `http://127.0.0.1:4200`, mounted read-only and using the repository's `nginx.conf`.
- Automation ran with Node 22.22.3 and Chrome DevTools Protocol 1.3. No automation dependency was
  added to the project.
- Cold loading used five Chrome processes, five independent temporary profiles, and
  `Network.setCacheDisabled({cacheDisabled:true})`. Each run began at `about:blank`, cleared
  local/session storage, and navigated to the scene with a run identifier in the query string.
  The HTTP cache was not reused between cold runs.
- Warm loading used one process and persistent profile. A warm-up navigation, excluded from the
  five results, ran first. Five navigations then ran with
  `Network.setCacheDisabled({cacheDisabled:false})`, preserving the profile's HTTP cache. Before
  each navigation, only `local_storage` and `session_storage` were cleared through
  `Storage.clearDataForOrigin`; disk cache, memory cache, and HTTP cache were **not** cleared.
- Every run sent the same payload through the existing `setSections` contract: six deterministic
  empty sections, one each for Desert, Forest, Sandstone, Snow, Nether, and Space.

Definitions:

- **cold**: five independent processes/profiles, with cache disabled through
  `Network.setCacheDisabled=true`;
- **warm**: one persistent profile, one uncounted warm-up navigation, and five navigations with
  cache enabled; local/session storage was cleared before each navigation to preserve the same map;
- **visible**: first visible canvas with non-zero dimensions;
- **ready**: first existing `tutorialScene` message with `ready=true`;
- **usable**: time in milliseconds from the navigation's `Performance.timeOrigin` until receipt of
  the **first** existing `tutorialScene` message simultaneously satisfying `ready === true` and
  `busy === false`. The listener, installed before navigation, records `performance.now()` at that
  moment; that is the reported value, without subtracting DCL or `Load`;
- **CDP transferred bytes**: sum of `Network.loadingFinished.encodedDataLength`, including headers
  and navigation;
- **logical resource size**: sum of Resource Timing `decodedBodySize`. The table shows
  subresources; navigation HTML adds 369.511 logical bytes in every run.

The JSON containing every run with its timings, states, counters, cache, and console data is
available in [`browser-baseline.json`](./evidence/browser-baseline.json). Its per-request capture
(2.932 entries) was later removed to keep the repository small: the file keeps a `requestDetail`
block derived from it (request totals by type, host and run, and the 30 distinct model URLs) and
records the commit and blob where the complete capture remains in Git history. No measured value
in this document depends on the removed detail.

This condition was not added for the measurement: it is part of the production world contract.
Internally, `ready` requires the scene to have received `setSections`, the current `rebuildCity`
to have completed, the player to have loaded, and no unit to appear in `tutorialFailedAssets`.
`busy` must be false: `city` mode, no active modal or transition, and the side panel collapsed. In
these ten runs, the first `ready=true` message already had `busy=false`, so “Ready” and “Usable”
match. T-08.5 must preserve this exact condition and the same time origin.

## Baseline summary — median as the primary value

The median is the primary representative value; the average and range are retained to show the
full dispersion. In particular, the 91.905,7 ms cold run was not discarded.

| Scenario |  Usable, median |     Average |     Minimum |     Maximum | Requests, median |  Transferred, median |
| -------- | --------------: | ----------: | ----------: | ----------: | ---------------: | -------------------: |
| Cold     | **41.656,6 ms** | 48.771,2 ms | 29.466,2 ms | 91.905,7 ms |          **203** | **13.894.621 bytes** |
| Warm     |  **7.528,9 ms** |  7.750,8 ms |  5.131,0 ms | 12.000,8 ms |          **203** |    **100.506 bytes** |

These values summarize the 3D scene supplied with the specified deterministic payload; they do not
summarize end-to-end loading of the Angular application.

### Five cold loads

| Run | DCL (ms) | Load (ms) | Visible (ms) | Ready/usable (ms) | Requests | Model requests | CDP transferred (bytes) | Logical subresources (bytes) | Slowest request           |
| --- | -------: | --------: | -----------: | ----------------: | -------: | -------------: | ----------------------: | ---------------------------: | ------------------------- |
| 1   |  1.833,3 |   1.953,2 |        1.855 |          41.656,6 |      203 |             32 |              13.894.531 |                   13.515.251 | Blackhole, 5.335,4 ms     |
| 2   |  4.366,5 |   4.855,0 |        8.245 |          35.402,5 |      187 |             33 |              13.986.282 |                   13.607.319 | Blackhole, 4.157,4 ms     |
| 3   |  2.258,8 |   2.609,8 |        4.710 |          91.905,7 |      190 |             33 |              14.022.969 |                   13.642.671 | Forest house, 15.290,2 ms |
| 4   |  2.215,7 |   2.379,0 |        2.126 |          29.466,2 |      203 |             32 |              13.894.536 |                   13.515.251 | asteroids, 2.654,9 ms     |
| 5   |  3.205,1 |   3.740,2 |        5.304 |          45.425,1 |      203 |             32 |              13.894.621 |                   13.515.251 | planter, 4.478,6 ms       |

Totals across the five runs: **986 requests**, 162 model requests, and **69.692.939 bytes**
transferred according to CDP.

| Metric                           | Median (primary) |      Average |    Minimum |    Maximum |
| -------------------------------- | ---------------: | -----------: | ---------: | ---------: |
| DOMContentLoaded (ms)            |      **2.258,8** |      2.775,9 |    1.833,3 |    4.366,5 |
| Load (ms)                        |      **2.609,8** |      3.107,4 |    1.953,2 |    4.855,0 |
| Canvas visible (ms)              |        **4.710** |        4.448 |      1.855 |      8.245 |
| World ready/usable (ms)          |     **41.656,6** |     48.771,2 |   29.466,2 |   91.905,7 |
| Requests                         |          **203** |        197,2 |        187 |        203 |
| Model requests                   |           **32** |         32,4 |         32 |         33 |
| CDP transferred bytes            |   **13.894.621** | 13.938.587,8 | 13.894.531 | 14.022.969 |
| Logical subresources (bytes)     |   **13.515.251** | 13.559.148,6 | 13.515.251 | 13.642.671 |
| Logical resources + HTML (bytes) |   **13.884.762** | 13.928.659,6 | 13.884.762 | 14.012.182 |

### Five warm loads

| Run | DCL (ms) | Load (ms) | Visible (ms) | Ready/usable (ms) | Requests | Model requests | CDP transferred (bytes) | Logical subresources (bytes) | Slowest request      |
| --- | -------: | --------: | -----------: | ----------------: | -------: | -------------: | ----------------------: | ---------------------------: | -------------------- |
| 1   |  1.107,2 |   1.115,9 |        1.265 |          12.000,8 |      187 |             33 |                 100.506 |                   13.619.831 | Comet, 1.121,6 ms    |
| 2   |  1.075,9 |   1.084,7 |          341 |           8.859,5 |      203 |             32 |                 100.506 |                   13.527.763 | HTML, 932,1 ms       |
| 3   |  1.882,9 |   1.892,1 |          445 |           7.528,9 |      203 |             32 |                 100.506 |                   13.527.763 | HTML, 1.611,1 ms     |
| 4   |    340,0 |     347,9 |          206 |           5.233,6 |      203 |             32 |                 100.506 |                   13.527.763 | Spaceprobe, 478,4 ms |
| 5   |    490,2 |     500,0 |          273 |           5.131,0 |      203 |             32 |                 100.506 |                   13.527.763 | HTML, 342,6 ms       |

Totals across the five runs: **999 requests**, 161 model requests, and **502.530 bytes**
transferred according to CDP. Resource Timing reported 0 transfer for cached subresources; CDP
retains 100.506 bytes per run corresponding to HTML navigation.

| Metric                           | Median (primary) |      Average |    Minimum |    Maximum |
| -------------------------------- | ---------------: | -----------: | ---------: | ---------: |
| DOMContentLoaded (ms)            |      **1.075,9** |        979,2 |      340,0 |    1.882,9 |
| Load (ms)                        |      **1.084,7** |        988,1 |      347,9 |    1.892,1 |
| Canvas visible (ms)              |          **341** |          506 |        206 |      1.265 |
| World ready/usable (ms)          |      **7.528,9** |      7.750,8 |    5.131,0 |   12.000,8 |
| Requests                         |          **203** |        199,8 |        187 |        203 |
| Model requests                   |           **32** |         32,2 |         32 |         33 |
| CDP transferred bytes            |      **100.506** |      100.506 |    100.506 |    100.506 |
| Logical subresources (bytes)     |   **13.527.763** | 13.546.176,6 | 13.527.763 | 13.619.831 |
| Logical resources + HTML (bytes) |   **13.897.274** | 13.915.687,6 | 13.897.274 | 13.989.342 |

### Network and console across the ten loads

- HTTP errors: **0**.
- Non-canceled failed requests: **0**.
- Models with errors: **0**.
- JavaScript exceptions: **0**.
- Each run recorded two pre-existing messages: an `error` for overlap between the “streak
  billboard” and another collider, and a `warning` for an intersection between trophy and podium.
- The variation of 187–203 requests and 32–33 model requests is retained as an observed result;
  no run was normalized or discarded.

## Visual verification by biome

Each biome was opened separately with cache disabled and a single section. In all six cases, the
world emitted `ready=true, busy=false`, with no HTTP errors, network failures, failed models, or
exceptions. The five console entries per run are audits of pre-existing colliders: streak
billboard, trapdoor, planters/shop, and trophy/podium.

| Biome     | Usable (ms) | Visual state                                                             | Network  | Evidence                                                |
| --------- | ----------: | ------------------------------------------------------------------------ | -------- | ------------------------------------------------------- |
| Desert    |     9.492,3 | Desert house and vegetation visible; no observable missing model/texture | 0 errors | [`biome-desert.png`](./evidence/biome-desert.png)       |
| Forest    |     9.675,5 | House and garden visible; no observable missing model/texture            | 0 errors | [`biome-forest.png`](./evidence/biome-forest.png)       |
| Sandstone |     6.411,0 | Sandstone portal visible; no observable missing model/texture            | 0 errors | [`biome-sandstone.png`](./evidence/biome-sandstone.png) |
| Snow      |    10.352,2 | Igloo/snow visible; no observable missing model/texture                  | 0 errors | [`biome-snow.png`](./evidence/biome-snow.png)           |
| Nether    |     5.635,6 | Nether portal and emission visible; no observable missing model/texture  | 0 errors | [`biome-nether.png`](./evidence/biome-nether.png)       |
| Space     |     7.311,0 | Probe/space terrain visible; no observable missing model/texture         | 0 errors | [`biome-space.png`](./evidence/biome-space.png)         |

Common pre-existing visual issue: from the initial camera, the market awning obscures much of the
foreground. In the general screenshots, a large translucent sign also crosses the upper/central
part of the view. This was not fixed. General evidence:
[`cold-1-all-biomes.png`](./evidence/cold-1-all-biomes.png) y
[`warm-1-all-biomes.png`](./evidence/warm-1-all-biomes.png).

## Size separation

| Concept                               |                                  Result |
| ------------------------------------- | --------------------------------------: |
| Physical size of `src/assets/roadmap` |                       101.512.417 bytes |
| Combined size of the 115 `.glb` files |           53.136.652 bytes (50,675 MiB) |
| Those assets copied into the build    | 101.512.417 bytes, identical by SHA-256 |
| Complete `dist/app/browser` build     |                       117.202.279 bytes |
| Cold transfer per run                 |         13.894.531–14.022.969 CDP bytes |
| Warm transfer per run                 |                       100.506 CDP bytes |
| Logical size used by the scene        |    approximately 13,88–14,01 MB per run |

These concepts are not interchangeable: the physical tree contains assets that a visit does not
request, the build adds application bundles, and HTTP transfer depends on resource selection,
gzip, and cache.

## Limitations

1. Chrome headless was measured on the integrated Intel GPU. A visible session, another GPU, or
   different system load may particularly affect WebGL reconstruction time.
2. Cold dispersion is high (29,5–91,9 s until usable); all five samples and their median are
   retained. The third cold run is an observed value, not a discarded one.
3. The complete Angular route could not be measured without a real session/backend/course. The
   static scene used the same `setSections` contract, but timings exclude login, Angular shell,
   and API.
4. The six sections used have no activities. The measurement covers the city and main models for
   the six biomes, not every possible island/challenge in a production course.
5. Three.js and its addons are downloaded from `unpkg.com`; for cold loads, the external network
   is part of the current measurement.
6. “Visible” only confirms a visible, dimensioned canvas. “Usable” uses the scene's existing semantic
   signal.
7. Screenshots are taken from the initial camera; the awning and sign limit visual inspection of
   areas behind them. No missing resources were detected through the network or the `ready` signal.
8. The complete Docker build is blocked by GitHub Packages token scopes. The served app uses the
   local production artifact and the repository's exact Nginx configuration.

## Sample candidates for T-08.2

This does not constitute a compression decision or execute T-08.2. Based on size, variety, and
presence in the scene, an initial sample for later evaluation could include:

- `Skeleton_Warrior.glb` (4.863.620 bytes), representing the four large skeleton models;
- `cactus_3.glb` (3.708.692 bytes), representing the `world`/hexagonal tree;
- `Spaceprobe-dec.glb` or `Blackhole-dec.glb` (2.107.760 / 1.892.040 bytes), loaded by Space;
- `avatar-low-poly-approved.glb` (1.916.676 bytes), because of its cross-cutting player role;
- `wooden_garden_house_low_poly.glb` (1.314.228 bytes), because it is the Forest target and was the
  slowest request in cold run 3;
- a CharacterV2 glTF + BIN family, so the sample does not cover only self-contained GLBs.

Large images (`biome_taiga.jpg` and animated GIFs) can be evaluated as a separate texture/media
sample if later scope includes them. No particular format or technique is recommended yet.

## How to repeat the measurement

1. Check out the specified commit on a working branch and confirm a clean `git status`.
2. Use Node >=22.22.3 and npm 10.9.3. Run `npm run auth`, followed by `npm run build:prod`; do not
   update dependencies or regenerate the lockfile.
3. Record duration and recursively measure `dist/app/browser`. Compare `src/assets/roadmap` with
   `dist/app/browser/assets/roadmap` by path, size, and SHA-256.
4. Serve `dist/app/browser` with `nginx:1.27-alpine` and the repository `nginx.conf`, as shown
   above. Verify `/healthz` and the scene URL.
5. In Chrome DevTools, Network:
   - enable “Disable cache” for each of five windows with independent profiles;
   - preserve the log, reload, send the deterministic payload through the existing
     `postMessage setSections`, and wait for `tutorialScene {ready:true,busy:false}`;
   - export or record DCL, Load, count, transferred data, resources, 4xx/5xx, and failures;
   - for warm loading, use a persistent profile, perform an uncounted warm-up reload, disable
     “Disable cache”, and repeat five times while clearing only local/session storage.
6. Preserve errors and warnings in Console. Do not clear the console between navigation and
   `ready=true`.
7. Repeat with one section for each value: Desert, Forest, Sandstone, Snow, Nether, and Space;
   capture the view once `ready=true` and `busy=false`.
8. Calculate minimum, maximum, average, and median without removing outliers. Keep on-disk bytes,
   build size, CDP transfer, and decoded logical size separate.

## Scope control

During T-08.1, no asset was compressed, converted, replaced, or deleted; no FBX files were removed;
no optimization was applied; no production code was modified; no dependency was added; and no
commit, push, or PR was created. The only new files are this document, the evidence JSON, and the
eight PNG screenshots.
