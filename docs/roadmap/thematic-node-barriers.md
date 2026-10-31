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
