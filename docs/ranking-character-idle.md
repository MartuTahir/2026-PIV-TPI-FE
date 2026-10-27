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

El ranking carga `assets/harbor/world/characters/Rig_Medium_General.glb` y selecciona `Idle_A`,
con el primer clip como alternativa si falta ese nombre. La instancia del mixer pertenece al
componente y anima solamente el cuerpo. Se evalúa el instante inicial antes de encuadrar el modelo;
después se actualiza junto con mascotas y cosméticos en el ciclo fuera de Angular.

Si el GLB no carga o no contiene clips, se conserva la visualización del avatar disponible.
Sin WebGL continúa mostrándose la foto o las iniciales. No cambia el contrato del backend.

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
{"extends":"../../tsconfig.spec.json","include":["../../src/app/features/ranking/ui/ranking-own-character/*.spec.ts","../../src/**/*.d.ts"]}
'@ | Set-Content node_modules/.cache/ranking-tsconfig.json
node node_modules/@angular/cli/bin/ng.js test --no-watch --include 'src/app/features/ranking/ui/ranking-own-character/*.spec.ts' --ts-config node_modules/.cache/ranking-tsconfig.json --progress=false
```

La configuración temporal, ignorada por Git, limita también la compilación TypeScript a estas
pruebas. Se usa el builder de pruebas de Angular; no se ejecuta `ng build`.

Cobertura: selección de `Idle_A` y pose antes del primer render; avance por cuadro; movimiento
reducido; clip alternativo; fallo de carga; GLB sin clips; limpieza del mixer; ensamblado tardío;
carga de animaciones tardía; fallback sin WebGL.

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
- Después del ajuste: dos archivos de pruebas, diez casos aprobados.
- ESLint focalizado sobre el componente y las nuevas pruebas: aprobado.
- Revisión visual pendiente: Computer Use detuvo el acceso a Edge porque no pudo determinar la URL
  actual con suficiente confianza. No se obtuvo una comparación visual de ranking y muelle.
- `npm run verify` queda pendiente para preparar la PR, por indicación del usuario.
- No se ejecuta `ng build` ni se abre una PR en esta etapa.
- La publicación inicial usó una excepción puntual del hook de push autorizada por el usuario;
  no se modificaron los hooks ni se publicó un estado `local-verify`.

La organización en resultado, causa, implementación, validación y evidencia sigue como referencia
la documentación de validación frontend de `baltasarrodriguezdev`, con contenido específico de este cambio.
