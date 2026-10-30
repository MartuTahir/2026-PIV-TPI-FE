# Evidencia visual de Lava

Capturas del motor real en Chrome headless, a 1600 × 960. Se usa un layout sintético de tres módulos generado con `genSectionWorld` (`lava-preview` / `lava`), los assets existentes y todas sus torres visibles. Los NPC se omiten del fixture; no se inicia sesión ni se llama al gateway.

| Captura                    | Verificación                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------- |
| [FX activado](./fx-on.png) | Relieve, cascadas, caldera inferior, volcanes y cielo propios; recorrido y edificios conservados. |
| [FX apagado](./fx-off.png) | La mesa, el fondo de tienda y los materiales originales vuelven con la misma cámara.              |

La ejecución estable no registró errores de página, de carga ni de compilación de shaders. El primer arranque del servidor de captura reconstruyó su caché de dependencias; se repitió la comprobación después de esa preparación. Las advertencias de Three.js sobre `Clock` y `PCFSoftShadowMap` pertenecen al motor existente y no se suprimieron.

Se revisaron ambas imágenes: el camino y las torres permanecen legibles, y no aparecen fondos ni geometría volcánica en la captura con FX apagado. Las pruebas automatizadas verifican además movimiento reducido, ausencia de raycasts decorativos, separación del terreno y liberación de recursos.

Estas capturas no son evidencia de permisos, rendimiento en un teléfono ni integración entre servicios. El build de producción y los checks remotos deben revisarse en el PR antes de sacarlo de draft.

La arquitectura y los pasos de revisión están en [la documentación del paisaje](../../roadmap/lava-immersive-fx.md).
