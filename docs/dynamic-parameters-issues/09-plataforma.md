# [Plataforma] Pedido: provisionar el topic `parameters.catalog.events` (+ `.DLT`)

> **Cómo usar este archivo.** Pegá en la issue todo lo que está debajo de la línea `---`. Lo de arriba es para quien la envía. Esta issue **no lleva la guía común**: es un pedido corto de infraestructura. **Se envía primero**: sin el topic, ningún micro puede publicar el catálogo.

| Dato                    | Valor                                                       |
| ----------------------- | ----------------------------------------------------------- |
| **Repo destino**        | `2026-P4-BE/tpi-system-compose` (nueva issue)               |
| **Equipo**              | Plataforma                                                  |
| **Etiquetas sugeridas** | `infra`, `kafka`, `backoffice-integration`                  |
| **Respuesta esperada**  | **[definir fecha]**                                         |
| **Contrato completo**   | **[enlace a la copia en `tpi-backoffice/docs/Contracts/`]** |

---

## Resumen

Pedimos que se agreguen **dos topics** al broker compartido: `parameters.catalog.events` y `parameters.catalog.events.DLT`. Es una sola línea por topic en `event-bus/init-topics.sh`.

## Contexto

El Backoffice (T12) va a permitir que un ADMIN cree **parámetros dinámicos** desde la pantalla. Para que cada microservicio pueda decir **qué parámetros sabe leer**, publica un evento nuevo, `PARAMETER_CATALOG_DECLARED`, al arrancar y cuando cambia su lista. Lo publican 8 equipos (T01, T02, T03, T05, T07, T08, T09 y T10) y lo consume **solo Backoffice**.

## Por qué un topic nuevo y no el de cada micro

Evaluamos publicar en `courses.events`, `challenges.events`, etc. y lo descartamos porque los consumidores de ingesta que ya tiene Backoffice:

- tratan la **clave Kafka como id de curso** (un evento con clave `T02_COURSES` quedaría registrado como un curso);
- comparten el grupo de consumidores `tema-12-backoffice-group`, y dos listeners del mismo grupo sobre un topic **se reparten las particiones**: cada evento lo vería solo uno.

Un topic dedicado evita las dos cosas y no toca a ningún otro consumidor.

## Qué pedimos

Agregar a `event-bus/init-topics.sh`:

```text
parameters.catalog.events
parameters.catalog.events.DLT
```

Propuesta de configuración (la ajustan ustedes según lo que hagan con el resto de los topics):

| Propiedad   | Propuesta                                                                                                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Particiones | De 1 a 3. La clave Kafka es `owner_microservice` (8 valores) y el volumen es mínimo: un mensaje por micro y por arranque.                                          |
| Retención   | **Al menos 7 días**, porque el consumidor de Backoffice arranca apagado y lee desde `earliest`: lo que se publique antes de que lo prendamos tiene que seguir ahí. |
| Productores | Los 8 micros (escritura).                                                                                                                                          |
| Consumidor  | Solo Backoffice, con el grupo `tema-12-backoffice-catalog-group` (lectura).                                                                                        |

## Preguntas

1. ¿El broker tiene **ACL por topic**? Si sí, necesitamos escritura para los 8 micros y lectura para Backoffice. Si no, ¿lo van a tener? El control de `producer` que hace Backoffice evita errores de configuración, **pero no es autenticación**.
2. ¿**Cuándo** va a estar disponible en dev y en el entorno compartido?
3. El 06/10 `administration.events` desapareció del broker (commit `7d65b38` de este repo) y después volvió. ¿Hay algo que debamos hacer para que `parameters.catalog.events` no corra la misma suerte?
4. ¿Los topics se crean solo con `init-topics.sh` o hay otro paso (por ejemplo para producción)?

## Qué pasa si no responden

Sin el topic, los micros no pueden publicar y el catálogo queda vacío. El ADMIN igual puede crear parámetros a mano, que salen con el aviso "Sin respaldo del micro". No se rompe nada existente.
