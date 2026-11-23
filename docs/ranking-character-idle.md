# Ranking — pose idle del personaje propio

## Resultado esperado

El personaje propio del podio usa la pose relajada `Idle_A` del muelle, mirando de frente.
La pose se aplica antes de calcular el encuadre y del primer render visible. La apariencia equipada,
los accesorios y las mascotas conservan el comportamiento existente.

## Problema y causa

El ensamblador modular devuelve el cuerpo en su pose de enlace (brazos extendidos, o T-pose).
Su método `tick` actualiza mascotas y cosméticos; no reproduce la animación del esqueleto humano.
El muelle crea un `AnimationMixer` sobre `AvatarBuild.body`, mientras que el ranking no lo hacía.

## Implementación

El ranking obtiene los clips de `AvatarAnimationsService` y selecciona `Idle_A`,
con el primer clip como alternativa si falta ese nombre. La instancia del mixer pertenece al
componente y anima solamente el cuerpo. Se evalúa el instante inicial antes de encuadrar el modelo;
después se actualiza junto con mascotas y cosméticos en el ciclo fuera de Angular.

Si el GLB no carga o no contiene clips, se conserva la visualización del avatar disponible.
Sin WebGL continúa mostrándose la foto o las iniciales. No cambia el contrato del backend.

### Caché de animaciones compartida con el muelle

`AvatarAnimationsService`, provisto en la raíz de Angular, carga
`assets/harbor/world/characters/Rig_Medium_General.glb` una sola vez por sesión de la aplicación.
Cachea la promesa en curso, por lo que las solicitudes simultáneas de ranking y muelle comparten
también la descarga y el parseo. Si falla, descarta esa promesa para permitir un nuevo intento.

La caché conserva únicamente los clips. Al terminar la carga se liberan las geometrías, materiales,
texturas directas y esqueletos de todas las escenas auxiliares, deduplicando recursos compartidos.
El GLB actual tiene seis mallas y un material, sin texturas. Ni la escena ni su parser quedan
guardados en el servicio. Cada personaje conserva su propio mixer y sus bindings: desmontar ranking
no invalida los clips ni interrumpe la animación del muelle.

### Tamaño y apoyo sobre el podio

El encuadre usa una cámara ortográfica y los límites de las mallas visibles. Excluye las alternativas
modulares ocultas y recalcula las cajas de las mallas con esqueleto después de aplicar la pose;
esas cajas podían conservar la extensión de la T-pose. La altura visible y el ancho necesario para
la mascota determinan el encuadre, con un margen superior del 4 % y el piso en el borde inferior.
La proyección del personaje y su mascota se reduce un 20 % respecto de la versión anterior,
únicamente en el podio del ranking, conservando los pies en el mismo piso. No se cambia la escala del muelle.

El canvas ocupa todo el ancho del escalón y mide 280 px de alto en oro y 240 px en los otros escalones.
En escritorio, el personaje de oro dispone del 180 % del ancho de su columna, centrado en el aire
libre sobre los escalones vecinos. En pantallas angostas vuelve al ancho de su columna.
Un `ResizeObserver` adapta la proyección al ancho disponible, sin deformar al personaje. El personaje
propio no tiene separación inferior ni se eleva al pasar el mouse; baja un token de espacio para
que los pies se apoyen sobre el borde del escalón.

Antes de encuadrar se ejecuta el primer `tick` de mascotas y cosméticos: las mascotas voladoras
todavía no están en su órbita cuando termina el ensamblado. El encuadre reserva espacio simétrico
para su recorrido, rotación y oscilación vertical; el piso se toma del cuerpo, no de la posición
inicial de la mascota. La cámara permanece estable durante la animación. El observador se desconecta
al salir, incluido el modo de movimiento reducido.

Al destruir el componente se cancelan los cuadros, se detienen las acciones y se desvincula el
mixer. No se destruyen geometrías ni materiales compartidos. Si el avatar termina de ensamblarse
después de salir de la pantalla, se libera con `detach`; si termina la carga de animaciones, no se
crea un mixer ni se vuelve a renderizar.

## Accesibilidad

Con `prefers-reduced-motion: reduce` se aplica la misma pose inicial relajada y se muestra estática,
sin iniciar el ciclo de animación. El canvas continúa siendo decorativo (`aria-hidden="true");
la identidad de la persona permanece en el contenido accesible del podio.

## Validación reproducible

Las pruebas usan objetos, pistas y bindings reales de Three.js. Solamente sustituyen el renderer
WebGL y la carga del GLB para poder ejecutarse sin GPU ni red.

```powershell
New-Item -ItemType Directory -Force node_modules/.cache | Out-Null
@'
{"extends":"../../tsconfig.spec.json","include":["../../src/app/features/ranking/ui/ranking-own-character/*.spec.ts","../../src/app/features/harbor/data-access/avatar-animations.service.spec.ts","../../src/**/*.d.ts"]}
'@ | Set-Content node_modules/.cache/ranking-tsconfig.json
node node_modules/@angular/cli/bin/ng.js test --no-watch --include 'src/app/features/ranking/ui/ranking-own-character/*.spec.ts' --include 'src/app/features/harbor/data-access/avatar-animations.service.spec.ts' --ts-config node_modules/.cache/ranking-tsconfig.json --progress=false
```

La configuración temporal, ignorada por Git, limita también la compilación TypeScript a estas
pruebas. Se usa el builder de pruebas de Angular; no se ejecuta `ng build`.

Cobertura: selección de `Idle_A` y pose antes del primer render; avance por cuadro; movimiento
reducido; clip alternativo; fallo de carga; GLB sin clips; limpieza del mixer; ensamblado tardío;
carga de animaciones tardía; fallback sin WebGL.
También se comprueba la proyección de los pies en el borde inferior, que las piezas ocultas no reduzcan
el tamaño del personaje y que la mascota conserve el mismo piso dentro del encuadre.
Se verifica además que la mascota esté posicionada antes del primer render y que el encuadre deje
espacio sobre su posición inicial y en el extremo opuesto de la órbita.
El margen de vuelo contempla la inclinación real de la mascota, sin reservar un haz de abducción
invertido encima del OVNI. Una regresión con un haz asimétrico comprueba que el cuerpo conserve
aproximadamente el 52 % de la altura del encuadre ancho tras la reducción solicitada del 20 %,
y los pies sigan en el borde inferior. Otra prueba verifica directamente el factor 0.8 de proyección.

La caché se prueba con cargas secuenciales y concurrentes, reintento tras un fallo, clips vacíos,
liberación única de recursos de varias escenas y reproducción con mixers independientes.
Una regresión del componente desmonta y vuelve a montar el personaje y comprueba una sola carga.

### Comprobación visual

1. Ingresar con una persona que tenga personaje y esté visible en el podio del ranking.
2. Comparar con el muelle: brazos relajados, misma apariencia y orientación frontal en ranking.
3. Revisar desde la primera aparición: cuerpo completo, pies visibles, accesorios y mascota sin recortes.
4. Activar movimiento reducido y recargar: pose relajada estática, sin T-pose inicial visible.
5. Salir y volver a ranking para comprobar que no queden animaciones de la instancia anterior.

## Evidencia y pendientes

- Rama creada y publicada desde `origin/develop` actualizado (`264d37e10`).
- Confirmado en el GLB local: contiene `Idle_A` e `Idle_B`.
- Regresión comprobada antes del ajuste: siete pruebas fallaban por ausencia de pose, mixer o
  control de cargas tardías; tres escenarios existentes pasaban.
- Después del ajuste de pose, encuadre, tamaño y caché: tres archivos de pruebas, veinticinco casos aprobados.
- ESLint focalizado sobre el componente y las nuevas pruebas: aprobado.
- El usuario confirmó la pose idle y revisó los ajustes de tamaño, apoyo y espacio de la mascota en
  el servidor local. Tras la última iteración solicitó actualizar la rama y la PR #1659.
- Compilación de desarrollo final aprobada y servidor local respondiendo HTTP 200.
- `npm run verify` completo y estado remoto `local-verify`: consultar el resultado actualizado en
  la PR #1659. La primera ejecución se detuvo por un error de caché de ESLint.
- No se ejecuta `ng build`; la compilación de producción corresponde a CI.
- La publicación inicial usó una excepción puntual del hook de push autorizada por el usuario;
  no se modificaron los hooks ni se publicó un estado `local-verify`.

La organización en resultado, causa, implementación, validación y evidencia sigue como referencia
la documentación de validación frontend de `baltasarrodriguezdev`, con contenido específico de este cambio.
