# Issues del catálogo de parámetros dinámicos

Una issue por equipo, cada una **completa y autosuficiente**: un humano o una IA de ese equipo puede leerla y saber qué construir, cómo y cómo verificarlo, sin abrir nada más.

**Contrato de referencia:** [`../dynamic-parameters-catalog-contract.md`](../dynamic-parameters-catalog-contract.md). Las issues lo resumen; si hay diferencias, manda el contrato.

## Archivos

| Orden | Archivo                                        | Equipo                   | Repo destino (nueva issue en…)           | Lleva guía común |
| ----- | ---------------------------------------------- | ------------------------ | ---------------------------------------- | :--------------: |
| 1     | [`09-plataforma.md`](./09-plataforma.md)       | Plataforma               | `2026-P4-BE/tpi-system-compose`          |        No        |
| 2     | [`01-t02-cursos.md`](./01-t02-cursos.md)       | T02 Cursos               | `2026-P4-BE/tpi-course`                  |        Sí        |
| 3     | [`02-t10-roadmap.md`](./02-t10-roadmap.md)     | T10 Roadmap              | `2026-P4-BE/tpi-roadmap`                 |        Sí        |
| 4     | [`03-t08-banco.md`](./03-t08-banco.md)         | T08 Banco                | `2026-P4-BE/tpi-accounting`              |        Sí        |
| 5     | [`04-t03-desafios.md`](./04-t03-desafios.md)   | T03 Desafíos             | `2026-P4-BE/tpi-engine-challenge`        |        Sí        |
| 6     | [`05-t05-practicos.md`](./05-t05-practicos.md) | T05 Prácticos            | `2026-P4-BE/tpi-practical-challenge`     |        Sí        |
| 7     | [`06-t07-llm.md`](./06-t07-llm.md)             | T07 LLM                  | `2026-P4-BE/tpi-llm`                     |        Sí        |
| 8     | [`07-t01-usuarios.md`](./07-t01-usuarios.md)   | T01 Usuarios             | `2026-P4-BE/tpi-users`                   |        Sí        |
| 9     | [`08-t09-mercado.md`](./08-t09-mercado.md)     | T09 Mercado              | _[verificar nombre del repo de Mercado]_ |        Sí        |
| 10    | [`10-backoffice-be.md`](./10-backoffice-be.md) | T12 Backoffice (interna) | `2026-P4-BE/tpi-backoffice`              |        No        |
| 11    | [`11-frontend.md`](./11-frontend.md)           | T12 Frontend (interna)   | `2026-P4-FE/2026-PIV-TPI-FE`             |        No        |

**Orden de envío:** Plataforma primero (sin el topic no se puede probar nada), después T02 y T10 (ya tienen contrato abierto con nosotros), T08, T03, T05, T07, T01 y T09. Las dos internas se abren cuando se decida el reparto del equipo.

## Cómo está armada cada issue de microservicio

```text
Título + tabla de envío           (para quien la manda; no se pega)
─────────────── --- ───────────────
Resumen                            qué pedimos, qué NO pedimos, datos del micro
Lo que pedimos a <micro>           parte específica: lo que ya sabemos de ellos y sus pedidos
Guía común                         igual en todas (entre las marcas cuerpo-comun:inicio / fin)
Preguntas para <micro>             7 comunes + las específicas, con formato de respuesta
```

La **guía común** (`_cuerpo-comun.md`) tiene las diez secciones: concepto, flujo, qué enviar, cómo implementarlo con código de referencia, cómo lo recibimos, cómo consumir, pruebas, checklist, qué no hacer y preguntas frecuentes. Está pensada para que una IA la use como especificación.

## Antes de enviar

1. **Reemplazar los marcadores:**
   - `[definir fecha]` (respuesta esperada).
   - `[enlace a la copia en tpi-backoffice/docs/Contracts/]`: **copiar primero el contrato** a ese repo, porque los equipos de Backend pueden no tener acceso al del FE.
   - `[enlace a la issue de Plataforma]`: se completa cuando se abra la issue 1.
   - El nombre del repo de Mercado.
2. **Confirmar con cada equipo** el `producer` (la issue se lo pregunta). Valores de partida: `tema-01-users-service`, `tema-02-cursos`, `tema-03-challenges-service`, `tema-05-practical-challenge-service`, `tema-07-llm-service`, `tema-08-accounting-service`, `tema-10-roadmap-service`.
3. Cada archivo pesa unos 37 KB y GitHub acepta hasta 65.536 caracteres por issue: **entran**. Si se agregan secciones, vigilar ese límite.

## Cambiar la guía común

La guía común se repite en los ocho archivos entre las marcas `<!-- cuerpo-comun:inicio -->` y `<!-- cuerpo-comun:fin -->`. `_cuerpo-comun.md` es el original con marcadores de sustitución (`{{OWNER}}`, `{{PREFIX}}`, `{{PRODUCER}}`, `{{MICRO}}`, `{{REPO}}`, `{{TOPIC_PROPIO}}`, `{{ISSUE_PLATAFORMA}}`). Si se cambia, hay que **rearmar los ocho archivos** con los datos de cada micro; no editar solo uno, porque dejarían de decir lo mismo.

## Decisiones ya tomadas (21/10/2026)

| #   | Decisión                                                                                                |
| --- | ------------------------------------------------------------------------------------------------------- |
| D1  | Cada micro declara su catálogo con un evento (no lo consultamos por REST ni lo cargamos a mano).        |
| D2  | Se puede crear un parámetro que el micro no declaró, con el aviso "Sin respaldo del micro".             |
| D3  | Un parámetro `PLANNED` se puede activar desde la pantalla, con el aviso "Pendiente en {micro}".         |
| D4  | Las reglas de dominio de `OBJECT` las valida el micro al leer; Backoffice solo aplica las declarativas. |
| D5  | El catálogo se publica en un topic dedicado, `parameters.catalog.events`, provisionado por Plataforma.  |
