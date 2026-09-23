# Practical flow runbook — run it with mocks (dev)

This runbook drives the whole practical-challenge flow **without a GitHub App or
an organization**, by pointing the backend Git provider at a local GitHub mock
and opening the workspace from a dev launcher. **It requires no code changes in
the backend**: only environment variables and the two mock servers.

It lives in the frontend repo (`mock-server/runbook.md`). The GitHub mock it
drives is in the backend repo (`scripts/mock-github/server.mjs`).

It is the **simple** version: the mock serves a fixed template tree
(`template/Main.java` and `template/README.md`), which is enough to open a
workspace and see its files. Commits are accepted. A repository whose name
contains `empty` is created empty (see
[Scenario "empty project"](#scenario-empty-project)).

---

## Setup (step by step)

**4 terminals** and the browser are used. Throughout this guide:

- `<BE>` = root of the microservice repo (`tpi-practical-challenge`).
- `<FE>` = root of the frontend repo (`2026-PIV-TPI-FE`).

Replace `<BE>` and `<FE>` with your local paths.

### Prerequisites

- **Node 18+** (`node -v`).
- **JDK 21 + Maven** (`mvn -v`). The repo's wrapper `mvnw.cmd` is incomplete
  (`.mvn/wrapper` is missing), so the system **`mvn`** is used.
- Free ports: **8090** (mock GitHub), **8086** (BE), **8001** (auth mock),
  **4200** (FE).

### Step 1 — Generate the private key (only once)

At the root of the BE repo:

```powershell
cd <BE>
node -e "const {generateKeyPairSync}=require('crypto');const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'}});require('fs').writeFileSync('mock-key.pem',privateKey)"
```

> `*.pem` is in `.gitignore`; it is not committed. (OpenSSL alternative:
> `openssl genpkey -algorithm RSA -out mock-key.pem -pkeyopt rsa_keygen_bits:2048`.)

### Step 2 — Terminal A: GitHub mock

```powershell
cd <BE>
node scripts/mock-github/server.mjs
# -> Mock GitHub API listening on http://127.0.0.1:8090 (org org-local)
```

### Step 3 — Terminal B: backend with the environment variables

In **this same terminal** (the variables only apply to this process):

```powershell
cd <BE>
$env:GIT_PROVIDER = 'github'
$env:GIT_GITHUB_BASE_URL = 'http://127.0.0.1:8090'
$env:GIT_GITHUB_ORGANIZATION = 'org-local'
$env:GIT_GITHUB_APP_ID = '123456'
$env:GIT_GITHUB_PRIVATE_KEY = Get-Content -Raw .\mock-key.pem
$env:GIT_GITHUB_BASE_TEMPLATE_REPOSITORY = 'org-local/base-template'
$env:GIT_GITHUB_BASE_TEMPLATE_COMMIT_SHA = '0000000000000000000000000000000000000000'
$env:GIT_SECRET_STORE = 'env'
mvn spring-boot:run
```

Notes:

- `GIT_GITHUB_ORGANIZATION` must match the mock's org (`MOCK_GITHUB_ORG`,
  default `org-local`).
- `GIT_GITHUB_INSTALLATION_ID` is optional (the mock resolves the installation).
- The key is passed **inline** via the environment (the full `.pem` is read).

### Step 4 — Verify that Git is "configured"

In a new terminal:

```powershell
$h = @{ 'X-Principal-Type'='user'; 'X-User-Id'='prof-1'; 'X-User-Roles'='PROFESSOR' }
Invoke-RestMethod "http://localhost:8086/api/practical-challenge/workspace/git/status" -Headers $h
```

It must return **`authorized: true`**.

### Step 5 — Terminal C: frontend auth mock

```powershell
cd <FE>
npm run mock:auth
```

### Step 6 — Terminal D: frontend

```powershell
cd <FE>
npm run dev
```

> The `authGuard` already has a development bypass
> (`if (!environment.production) return true;` in
> `src/app/core/auth/auth.guard.ts`), so **you do not need to log in**. The app
> still does not restore the session on reload (`checkSession()` is not wired
> into startup); when it is, the bypass can be removed. If you want to log in
> anyway, the auth mock accepts `admin@utn.edu.ar` / `admin123`.

### Step 7 — Browser

1. Open the **dev launcher**: `http://localhost:8001/dev`.
2. Click **Demo (algoritmo)** → redirects to the workspace (`ready`).

---

## Structure

```
<FE>/mock-server/
  runbook.md         # this document
  server.mjs         # dummy auth mock + dev bootstrap endpoint
  dev-launcher.html  # scenario launcher served at /dev
  db.json            # seeded users

<BE>/scripts/mock-github/
  server.mjs         # GitHub API mock (Node, no dependencies)
```

## Mock configuration

| Variable           | Default     | Description                                |
| ------------------ | ----------- | ------------------------------------------ |
| `MOCK_GITHUB_PORT` | `8090`      | port it listens on                         |
| `MOCK_GITHUB_ORG`  | `org-local` | login returned in `GET /app/installations` |

## Scenario "empty project"

When the **name** of a generated repository contains `empty`, the mock creates it
with an empty tree (no files). The frontend launcher uses it for the
**Empty project** scenario: the backend creates the challenge with
`challengeId = "empty-…"` (within the 36-char id limit of the backend), so the
`challenge-empty-…` repos start with no files and the workspace opens in `ready`
with "no files yet".

## Scenario launcher (dev)

The frontend mock server serves a launcher at **`http://localhost:8001/dev`**
(development only) with buttons to test **opening the attempt** (HU04):

| Group            | Button                           | Expected FE state      |
| ---------------- | -------------------------------- | ---------------------- |
| Opens in the IDE | Demo (algoritmo)                 | `ready`                |
| Opens in the IDE | Proyecto vacío                   | `ready` (no files)     |
| Does not open    | Otra modalidad (refactorización) | `unsupported-modality` |
| Does not open    | Otro alumno                      | `error` (files 403)    |
| Does not open    | Aviso incompleto                 | `invalid-notice`       |
| Does not open    | Aviso que no corresponde         | `invalid-notice`       |
| Does not open    | Intento inexistente              | `attempt-not-found`    |
| Does not open    | Desafío inexistente              | `challenge-not-found`  |

Each button creates real data in the backend (through the frontend mock server,
`POST /api/v1/dev/practical-attempt`) and navigates to the workspace.

### Manual scenarios (no button)

These need a manual action during the resolution/delivery flow, because the mock
does not reproduce rate limits or conflicts:

| Scenario                       | Steps                                                                                                         | Expected FE state                                       |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Mobile                         | Open the workspace on a phone, or use DevTools device emulation with a coarse pointer or a width under 1024px | `mobile`                                                |
| Transient error (503)          | Stop the backend and open a valid attempt                                                                     | `error` + Reintentar                                    |
| Workspace not configured (503) | Start the backend without the Git environment variables, then open an attempt                                 | `error` with the 503 problem                            |
| Second submit (409)            | Load the attempt in two tabs, submit in tab A, then submit in tab B                                           | A goes read-only; B shows "El intento ya fue entregado" |
| Reference conflict (409)       | Two manual saves almost at the same time, or a direct call                                                    | One save wins; the other shows the conflict message     |
| Rate limit (429)               | Not reproducible with the mock; needs a provider (or a mock) that answers 429 with `Retry-After`              | Retry hint                                              |

## Restart / update

- If you change **`<BE>/scripts/mock-github/server.mjs`** → restart Terminal A.
- If you change **`<FE>/mock-server/server.mjs`** → restart Terminal C.
- If you change **BE code** → restart Terminal B.
- If you change **FE code** → `ng serve` recompiles on its own; refresh the browser.

## Limitations

- **Simple version:** the file tree is fixed; `sync`/`submit` do not change what
  is read (that would require tracking the tree per branch).
- **In-memory state:** restarting the mock loses repos/blobs; attempts already
  created in the BE would point to repos that the mock "forgot" (create a demo
  attempt again).
- **It does not validate auth or permissions**, nor does it reproduce rate
  limits/conflicts.
- **Dev only**: the key is disposable and must never be used against real GitHub.

## Security

- The mock injects/ignores credentials and runs on `127.0.0.1`.
- Do not expose it outside localhost.
- The generated key is disposable; do not reuse it for anything real.
