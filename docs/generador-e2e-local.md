# Generador de preguntas teóricas: flujo E2E en local

> Cómo probar de punta a punta el generador de preguntas teóricas con IA: el docente pide un
> borrador, lo revisa, lo aprueba y lo importa al banco de teóricos.
> Historia: G04-HU92 (flujo completo), sobre HU85 a HU87 y el generador del LLM (EP-11).

## 1. Qué hace cada pieza

| Paso                      | Dónde ocurre                           | Endpoint                                                |
| ------------------------- | -------------------------------------- | ------------------------------------------------------- |
| Pedir el borrador         | LLM (`llm-service`)                    | `POST /api/llm/v1/courses/{cohort}/generation-requests` |
| Ver el borrador y revisar | LLM                                    | `GET …/generation-requests/{id}/draft`                  |
| Aprobar el conjunto       | LLM                                    | `POST …/generation-requests/{id}/approval`              |
| Importar al banco         | Teóricos (`tpi-theoristcal-challenge`) | `POST /api/theoretical-challenge/items` con `origin`    |

El front llama a todos a través de `proxy.conf.json`, sin API Gateway.

## 2. Servicios que tienen que correr

| Servicio           | Puerto | Para qué                                 | Cómo                                                                            |
| ------------------ | ------ | ---------------------------------------- | ------------------------------------------------------------------------------- |
| Front              | 4200   | La pantalla del docente                  | `npm run dev`                                                                   |
| LLM                | 8007   | Pedido, borrador, revisión, aprobación   | `./mvnw spring-boot:run` (ver §3)                                               |
| PostgreSQL del LLM | 5432   | Base del LLM (usuario `llm`, base `llm`) | `docker compose up postgres` en el repo del LLM                                 |
| Teóricos           | 8088   | Banco de preguntas                       | `./mvnw spring-boot:run` (perfil `dev`, H2, sin Docker)                         |
| Cursos (Tema 02)   | 8080   | Lista de cohortes del docente            | **Repo aparte, no está en este workspace.** Sin él el front no muestra cohortes |

> Si el servicio de cursos no está, el front no tiene cohorte que elegir y el flujo no arranca.
> Ese servicio lo levanta el equipo de cursos.

## 3. Configuración del LLM para la demo

El generador viene apagado por defecto. Para la demo local hay que encender el productor
**demo** (proveedor fake, sin costo de IA):

```bash
# Perfiles: dev (habilita el productor demo) + workbench (guarda las credenciales cifradas
# localmente, sin Vault). Solo con workbench el almacenamiento local es válido.
SPRING_PROFILES_ACTIVE=dev,workbench
LLM_CREDENTIALS_STORE=local
# Obligatoria: base64 de 32 bytes. Tiene que ser LA MISMA en cada arranque, o las credenciales
# guardadas dejan de descifrarse (AEADBadTagException). Guardala en un archivo local, no en el repo.
LLM_CREDENTIALS_MASTER_KEY=<base64 de 32 bytes>
# Obligatoria aunque no haya servicio de cursos (el valor por defecto de workbench es localhost:8080).
LLM_COURSES_BASE_URL=http://localhost:8080
# El proxy del front apunta a 8007; el valor por defecto del LLM es 8086.
SERVER_PORT=8007
LLM_GENERATOR_JOBS_ENABLED=true
LLM_GENERATOR_JOBS_PRODUCER=demo
LLM_GENERATOR_DEMO_MATERIAL_PATH=/ruta/absoluta/material-demo.json
LLM_GENERATOR_DEMO_MATERIAL_ALL_COHORTS=true
LLM_GENERATOR_REQUIRE_MEMBERSHIP=false
LLM_GENERATOR_JOBS_DAILY_QUOTA=20
LLM_PROVIDER_FAKE_ENABLED=true
```

Antes del primer arranque, Postgres con la extensión `vector` (`CREATE EXTENSION vector;` en la base
`llm`). Con `docker run -d -p 5432:5432 -e POSTGRES_DB=llm -e POSTGRES_USER=llm -e POSTGRES_PASSWORD=llm
pgvector/pgvector:pg16` alcanza.

El material de demo tiene que tener **al menos tantos fragmentos distintos como preguntas pidas**.
Con menos, el pedido falla con `INSUFFICIENT_MATERIAL` (es la regla de no inventar respaldo).

- `REQUIRE_MEMBERSHIP=false`: cualquier docente opera sobre cualquier cohorte y el LLM no llama
  al servicio de cursos. **Con `producer=real` esto no se puede usar** (el arranque lo rechaza).
- `DAILY_QUOTA`: el valor por defecto es 3 pedidos por día y por docente y curso.
- `ALL_COHORTS=true`: el material de demo sirve para cualquier cohorte.

### Material de demo

El JSON del material tiene esta forma (claves en snake_case):

```json
{
  "course_cohort_id": "00000000-0000-0000-0000-000000000001",
  "documents": [
    {
      "id": "00000000-0000-0000-0000-0000000000a1",
      "name": "Estructuras de datos",
      "page_count": 1,
      "fragments": [
        {
          "id": "00000000-0000-0000-0000-0000000000b1",
          "page_number": 1,
          "chunk_index": 0,
          "text": "Una pila es una estructura LIFO: el último elemento que entra es el primero que sale."
        }
      ]
    }
  ]
}
```

Para que el generador tenga suficiente respaldo conviene más de un fragmento con texto real.

## 4. Identidad en el proxy de desarrollo

El LLM no recibe el Gateway en local, así que el proxy manda la identidad fija. Ya está
configurada en `proxy.conf.json`:

- `/api/llm`: usuario `3f0c2a7e-6d1b-4b8e-9a52-1c7d4e9f0a11` con rol `PROFESSOR`. El generador
  exige un UUID y el rol docente.
- `/api/theoretical-challenge`: usuario `dev-professor-1` con rol `PROFESSOR`.

## 5. Recorrido de prueba

1. Entrar al front como docente y abrir el generador de la cohorte.
2. Pedir un borrador con tipos `multiple_choice`, `true_false`, `short_answer` y `open_answer`.
3. Esperar a que el pedido pase de generando a listo (el worker corre cada 2 segundos).
4. Abrir el borrador, revisar cada pregunta: aprobar, editar o descartar.
5. Aprobar el conjunto. Solo se importan las preguntas aprobadas de un borrador aprobado.
6. Pulsar **Importar al banco**. Cada pregunta crea un ítem con su origen (`generation_request_id`,
   `position`, `course_cohort_id`).
7. Repetir la importación: las preguntas ya importadas vuelven como "ya estaban importadas" (HTTP
   200 del banco) y no se duplican.

### Reglas de la importación

| Tipo              | Qué viaja al banco                                                                                  |
| ----------------- | --------------------------------------------------------------------------------------------------- |
| `MULTIPLE_CHOICE` | opciones en `payload.options` y `criterion.correct_index`                                           |
| `TRUE_FALSE`      | `criterion.correct_value`                                                                           |
| `SHORT_ANSWER`    | la palabra esperada en `criterion.answers`. Sin respuesta, el banco rechaza con `answers_min_size`  |
| `OPEN_ANSWER`     | el enunciado en `payload.instructions` y la guía en `criterion.rubric` (la guía no llega al alumno) |

## 6. Límites conocidos de esta demo

- **Proveedor fake:** el borrador no sale de un modelo real, sale del generador de demo. Para IA
  real hay que usar `producer=real`, con material indexado en RAG y las claves de proveedor
  cargadas en el Vault (ADR-027). No está probado en local.
- **Cupo diario** de 3 pedidos por docente y curso, salvo que se suba la variable.
- **Sugerencias de corrección** de las respuestas abiertas (HU91): dependen de que la importación
  mande `course_cohort_id`. Desde esta versión del front lo manda; las preguntas importadas antes
  no lo tienen.
- **H07 (entrega a otro servicio):** no está implementada. La entrega al banco es la importación
  manual del front (HU87).

## 7. Qué está verificado y qué no

- **Verificado por código:** el contrato de tipos entre LLM, front y banco; el `origin` que acepta
  el banco; el mapeo del front a cada tipo; la identidad que exige el LLM.
- **No verificado** (no se levantaron los servicios en el entorno de desarrollo): el arranque real
  del LLM con el perfil `dev`, la lectura del material de demo, y el recorrido completo de punta a
  punta. Si algo falla en el recorrido, es el primer lugar a mirar.
