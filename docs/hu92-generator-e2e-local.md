# Theory question generator: local E2E flow

> How to test the AI theory question generator end to end: the professor asks for a draft,
> reviews it, approves it and imports it into the theoretical challenges bank.
> Story: G04-HU92 (full flow), on top of HU85 to HU87 and the llm-service generator (EP-11).

## 1. What each piece does

| Step                      | Where it happens                                     | Endpoint                                                |
| ------------------------- | ---------------------------------------------------- | ------------------------------------------------------- |
| Ask for the draft         | LLM (`llm-service`)                                  | `POST /api/llm/v1/courses/{cohort}/generation-requests` |
| Read and review the draft | LLM                                                  | `GET …/generation-requests/{id}/draft`                  |
| Approve the set           | LLM                                                  | `POST …/generation-requests/{id}/approval`              |
| Import into the bank      | Theoretical challenges (`tpi-theoristcal-challenge`) | `POST /api/theoretical-challenge/items` with `origin`   |

The front calls all of them through `proxy.conf.json`, without the API Gateway.

## 2. Services that must be running

| Service                | Port | What for                                  | How                                                                             |
| ---------------------- | ---- | ----------------------------------------- | ------------------------------------------------------------------------------- |
| Front                  | 4200 | The professor screen                      | `npm run dev`                                                                   |
| LLM                    | 8007 | Request, draft, review, approval          | `./mvnw spring-boot:run` (see §3)                                               |
| LLM PostgreSQL         | 5432 | LLM database (user `llm`, database `llm`) | `docker compose up postgres` in the LLM repo                                    |
| Theoretical challenges | 8088 | Question bank                             | `./mvnw spring-boot:run` (`dev` profile, H2, no Docker)                         |
| Courses (Tema 02)      | 8080 | The professor's cohorts                   | **Separate repo, not in this workspace.** Without it the front shows no cohorts |

> Without the courses service the front has no cohort to choose and the flow does not start, and
> the bank rejects every import with 403 (or 503 if it does not answer). The courses team runs that
> service.

## 3. LLM configuration for the demo

The generator is off by default. For the local demo, turn on the **demo** producer (fake provider,
no AI cost):

```bash
# Profiles: dev (enables the demo producer) + workbench (stores the credentials encrypted
# locally, without Vault). Local storage is only valid with workbench.
SPRING_PROFILES_ACTIVE=dev,workbench
LLM_CREDENTIALS_STORE=local
# Required: base64 of 32 bytes. It must be THE SAME on every start, or the stored credentials
# can no longer be decrypted (AEADBadTagException). Keep it in a local file, not in the repo.
LLM_CREDENTIALS_MASTER_KEY=<base64 of 32 bytes>
# Required even without a courses service (the workbench default is localhost:8080).
LLM_COURSES_BASE_URL=http://localhost:8080
# The front proxy points to 8007; the LLM default is 8086.
SERVER_PORT=8007
LLM_GENERATOR_JOBS_ENABLED=true
LLM_GENERATOR_JOBS_PRODUCER=demo
LLM_GENERATOR_DEMO_MATERIAL_PATH=/absolute/path/demo-material.json
LLM_GENERATOR_DEMO_MATERIAL_ALL_COHORTS=true
LLM_GENERATOR_REQUIRE_MEMBERSHIP=false
LLM_GENERATOR_JOBS_DAILY_QUOTA=20
LLM_PROVIDER_FAKE_ENABLED=true
```

Before the first start, PostgreSQL needs the `vector` extension (`CREATE EXTENSION vector;` in the
`llm` database). `docker run -d -p 5432:5432 -e POSTGRES_DB=llm -e POSTGRES_USER=llm -e
POSTGRES_PASSWORD=llm pgvector/pgvector:pg16` is enough.

The demo material must have **at least as many distinct fragments as questions you ask for**. With
fewer, the request fails with `INSUFFICIENT_MATERIAL` (the rule of not inventing support).

- `REQUIRE_MEMBERSHIP=false`: any professor works on any cohort and the LLM does not call the
  courses service. **It cannot be used with `producer=real`** (the start rejects it).
- `DAILY_QUOTA`: the default is 3 requests per day per professor and course.
- `ALL_COHORTS=true`: the demo material serves any cohort.

### Demo material

The material JSON has this shape (snake_case keys):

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

For the generator to have enough support, use more than one fragment with real text.

## 4. Identity in the development proxy

The LLM gets no Gateway locally, so the proxy sends a fixed identity. It is already configured in
`proxy.conf.json`:

- `/api/llm`: user `3f0c2a7e-6d1b-4b8e-9a52-1c7d4e9f0a11` with role `PROFESSOR`. The generator
  requires a UUID and the professor role.
- `/api/theoretical-challenge`: the same user, with role `PROFESSOR`. The bank (HU111) answers 403
  `item.course.not_teacher` to a user id that is not a UUID, and to a user who is not a teacher
  with write access of the cohort. So importing locally needs the courses service (Tema 02)
  running, with this user as `PROFESSOR` or `GESTOR` with write access of the cohort.

## 5. Test walkthrough

1. Sign in to the front as a professor and open the generator of the cohort.
2. Ask for a draft with the types `multiple_choice`, `true_false`, `short_answer` and `open_answer`.
3. Wait for the request to go from generating to ready (the worker runs every 2 seconds).
4. Open the draft and review each question: approve, edit or discard it.
5. Approve the set. Only the approved questions of an approved draft are imported.
6. Press **Importar al banco**. Each question creates an item with its origin
   (`generation_request_id`, `position`, `course_cohort_id`).
7. Import again: the questions already imported come back as "ya estaban importadas" (HTTP 200 from
   the bank) and are not duplicated.

### Import rules

| Type              | What reaches the bank                                                                                             |
| ----------------- | ----------------------------------------------------------------------------------------------------------------- |
| `MULTIPLE_CHOICE` | the options in `payload.options` and `criterion.correct_index`                                                    |
| `TRUE_FALSE`      | `criterion.correct_value`                                                                                         |
| `SHORT_ANSWER`    | the expected word in `criterion.answers`. Without an answer, the bank rejects it with `answers_min_size`          |
| `OPEN_ANSWER`     | the statement in `payload.instructions` and the guide in `criterion.rubric` (the guide never reaches the student) |

## 6. Known limits of this demo

- **Fake provider:** the draft does not come from a real model, it comes from the demo generator.
  Real AI needs `producer=real`, with material indexed in RAG and the provider keys stored in Vault
  (ADR-027). Not tested locally.
- **Daily quota** of 3 requests per professor and course, unless the variable is raised.
- **Correction suggestions** for open answers (HU91): they depend on the import sending
  `course_cohort_id`. From this version the front sends it; questions imported earlier do not have
  it.
- **H07 (delivery to another service):** not implemented. The delivery to the bank is the manual
  import of the front (HU87).

## 7. What is verified and what is not

- **Verified in the code:** the type contract between the LLM, the front and the bank; the `origin`
  the bank accepts; the front mapping of each type; the identity the LLM requires.
- **Not verified** (the services were not started in the development environment): the real start
  of the LLM with the `dev` profile, the reading of the demo material, and the full walkthrough. If
  something fails in the walkthrough, start looking there.
