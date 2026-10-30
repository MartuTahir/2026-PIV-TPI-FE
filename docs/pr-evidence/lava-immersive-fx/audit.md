# Auditoría técnica del paisaje de Lava

## Integridad

La implementación mantiene la identidad low poly y el recorrido del juego. El decorado vive en un grupo con propiedad explícita de recursos y no modifica permisos, selección, colisiones ni progreso. El detector de Impeccable no informó hallazgos en los dos archivos del motor revisados; `ui:review:pr` tampoco encontró bloqueantes ni sugerencias nuevas. Esos escáneres no sustituyen la inspección de un canvas WebGL.

## Evaluación del cambio

| Dimensión                    | Puntaje   | Evidencia y límite                                                                                                                                                                                       |
| ---------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accesibilidad                | 3/4       | Movimiento reducido conserva una escena estática; el decorado no intercepta raycasts. No se añaden controles DOM. La navegación completa con lector de pantalla queda fuera del alcance de este paisaje. |
| Rendimiento                  | 3/4       | Geometría estática agrupada, instancias, cantidades acotadas y pausa de cargas de partículas. Falta medir FPS en hardware móvil físico.                                                                  |
| Adaptación                   | 3/4       | Se conserva el canvas y el controlador de cámara existentes; se amplía el plano lejano en etapas grandes. Las capturas son de escritorio y no prueban gestos táctiles.                                   |
| Temas                        | 4/4       | Pruebas de FX repetido en `tabletop` y `arcade`, recuperación del fondo y materiales; otros biomas conservan sus estados.                                                                                |
| Integridad de implementación | 4/4       | Limpieza idempotente, rollback de construcción, fallback jugable y preservación del layout, comprobados por pruebas.                                                                                     |
| **Total**                    | **17/20** | **Bueno, con límites de evidencia identificados.**                                                                                                                                                       |

## Problemas corregidos durante la revisión

- **P1: un fallo del decorado podía interrumpir la carga de la etapa.** El constructor libera lo que ya posee y el servicio recupera el tablero jugable. Una textura de tienda tardía también puede completar ese fallback.
- **P2: el cielo podía recortarse en mapas grandes.** El paisaje indica el alcance necesario; la cámara recupera su proyección original al desactivar FX o liberar el grupo.
- **P2: el test de limpieza del indicador omitía el nuevo subsistema.** Su fixture usa `Object.create` y se actualizó con el estado que normalmente inicializa el constructor.

No se observaron P0/P1 pendientes en el cambio de Lava revisado. Las advertencias existentes de Three.js sobre APIs obsoletas no se silenciaron ni se intentó migrar todo el motor como parte de este PR.

## Antes de salir de draft

Revisar los checks del CI y realizar una comprobación en un dispositivo móvil físico, incluyendo gestos, movimiento reducido y estabilidad de la etapa tras varias entradas y salidas. Las [capturas](./README.md) son evidencia de un fixture del motor real, no de la integración con cuentas o el gateway.
