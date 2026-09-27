# Modo de desarrollo (dev mode)

Este documento explica los perfiles de desarrollo del frontend, por qué existen, qué
alcance tienen y cómo se usan. Es documentación de uso interno del equipo de Tema 05; no
forma parte del código productivo ni del bundle que se despliega.

## Qué es

El frontend se sirve con Angular Dev Server (`ng serve`) y un proxy de desarrollo
(`proxy.conf.json` o `proxy.conf.mock.cjs`) que redirige las llamadas `/api/...` a los
microservicios locales. Para poder probar el flujo de desafíos prácticos sin depender de
todos los servicios de la cátedra existen tres perfiles:

- `npm run dev`: proxy por defecto (`proxy.conf.json`), identidad fija de alumno.
- `npm run dev:mock`: proxy alternativo (`proxy.conf.mock.cjs`) que apunta la ruta de
  Tema 05 al mock local para el tutor.
- `npm run dev:professor`: mismo proxy que `dev`, pero con identidad fija de profesor.

Los tres comparten el mismo código y el mismo build; lo único que cambia es el destino de
`/api/practical-challenge` y el header de rol que el proxy inyecta en cada request.

## Por qué existe

1. **Tema 01 (Identidad) todavía no existe.** El login se resuelve con el mock server de
   `mock-server/` en `http://localhost:8001`. `proxy.conf.json` ya apunta `/api/v1/auth`
   a ese puerto, así que el mock de auth es necesario en los tres modos.
2. **El tutor externo todavía es un fake.** El backend de Tema 05 expone las rutas del
   tutor, pero el proveedor LLM real aún no está integrado. El mock permite simular la
   conversación como alternativa al tutor fake del backend.
3. **El dev-server tiene un único target por ruta.** Como el mock vive en otro puerto
   (`:8001`), para que las respuestas del tutor las sirva el mock hace falta un perfil de
   proxy distinto. De ahí `dev:mock`.
4. **No hay todavía autenticación/autorización real por rol.** Para poder probar los
   endpoints protegidos por rol (alumno vs. profesor) sin depender de Tema 01, el proxy
   inyecta un header de rol fijo según el perfil elegido. Esto es lo que separa
   `dev:professor` de los otros dos.

## Los modos

### `npm run dev` (backend real, alumno)

- Proxy por defecto: `/api/practical-challenge` → `http://localhost:8086` (backend real,
  con header fijo `STUDENT`); `/api/v1/auth` → `http://localhost:8001` (mock de auth).
- La apertura del intento, el guardado y la entrega se ejecutan contra el backend real y,
  a través de él, contra GitHub con el proveedor configurado.
- El desafío y el intento del launcher son reales (los crea el backend de forma
  descartable y sin contenido de plantilla).
- El archivo que abre el IDE (`template/src/Main.java`) es una semilla que el launcher
  commitea al workspace (vía `POST /workspace/sync`); no proviene del desafío en GitHub.
  El desafío demo no tiene plantilla, así que sin la semilla el proyecto aparecería vacío.
  La semilla es un `Main` ejecutable (lee dos enteros e imprime la suma).
- El demo (algoritmo) reutiliza el desafío `demo-sum`: el backend local sirve su suite
  fija, así que la entrega se evalúa de verdad y llega a una nota sin autorizar tests.
- La entrega commitea el snapshot final y congela el intento. El backend inicia la
  evaluación y el frontend consulta `GET /attempts/{id}/correction` hasta recibir el
  resultado. `POST /engine/evaluate` se usa únicamente para un reintento manual.
- Requiere el backend de Tema 05 corriendo en `:8086` con proveedor Git configurado, con
  `app.engine.sandbox.mode=local` para poder evaluar sin el microservicio de Sandbox
  (Tema 06): el backend compila y ejecuta el código con su `LocalRunnerClient`, que **no
  aísla el código** como lo haría un sandbox real. Usalo solo con soluciones controladas;
  si el runner no está disponible o algo falla, la corrección puede quedar
  `PARTIAL_PENDING` o `ERROR`, y el panel lo refleja.

### `npm run dev:mock` (tutor simulado, alumno)

- Proxy alternativo: copia el de `npm run dev` (identidad `STUDENT` incluida) pero apunta
  `/api/practical-challenge` a `http://localhost:8001` (mock).
- El mock reemplaza **únicamente** las respuestas del tutor; reenvía todo lo demás
  (intento, desafío, archivos del workspace, guardado, entrega, evaluación y corrección)
  al backend real en `:8086`.
- Abre el IDE con la misma semilla del launcher (contenido simulado, no de GitHub).
- Permite recorrer el flujo completo incluida la evaluación real, con el tutor simulado.
- Requiere el backend de Tema 05 corriendo en `:8086` (el mock le reenvía las requests).

### `npm run dev:professor` (backend real, profesor)

- Mismo proxy que `npm run dev`, pero con header fijo `PROFESSOR` en lugar de `STUDENT`.
- Sirve para probar creación y autoría de desafíos en `/challenges/practical/authoring`;
  no está pensado para entregar como alumno.
- El launcher del mock (`POST /api/v1/dev/practical-attempt`) también puede fabricar
  headers de desarrollo `PROFESSOR` o `MS` al crear el desafío/intento de prueba; eso es
  independiente de qué usuario inició sesión en el mock de auth, y no valida roles reales
  ni consulta a Tema 03.
- Requiere el backend de Tema 05 corriendo en `:8086`, igual que `npm run dev`.

## Alcance

- Solo afecta al dominio de Tema 05 (desafíos prácticos). No cambia producción ni otros
  temas.
- `proxy.conf.mock.cjs`, `mock-server/` y el launcher son herramientas de desarrollo:
  no se importan desde `src/` y no entran al bundle.

## Limitaciones

- En `dev:mock` las respuestas del tutor son simuladas; no validan el contrato real con el
  LLM externo.
- Los headers de rol que inyecta el proxy (`STUDENT` / `PROFESSOR`) permiten probar
  endpoints protegidos por rol, pero **no son autenticación ni autorización real** y no
  deben tomarse como medida de seguridad.
- El login siempre pasa por el mock de auth (Tema 01 pendiente).
- Los desafíos e intentos que crea el launcher son descartables.
- El contenido que se ve en el IDE es una semilla del launcher, no contenido real del
  desafío en GitHub.

## Requisitos previos

- Node.js y npm instalados (ver `package.json` para las versiones recomendadas).
- Dependencias del FE instaladas, incluido el paquete privado `@2026-p4-fe/ui`. Para
  instalarlo hace falta iniciar sesión en GitHub Packages:

  ```bash
  npm run auth
  ```

- Puertos libres: `4200` (FE), `8001` (mock) y `8086` (BE).

## Cómo se usa

1. Levantá el backend de Tema 05 en `:8086` con su proveedor Git configurado (ver la
   documentación del backend).
2. En otra terminal, levantá el mock de auth (necesario en los tres modos):

   ```bash
   npm run mock:auth
   ```

3. Elegí el modo:

   ```bash
   npm run dev          # backend real (incluye la evaluación), alumno
   npm run dev:mock     # tutor simulado, resto contra el backend real, alumno
   npm run dev:professor # backend real, identidad de profesor
   ```

4. Para el flujo de alumno: abrí el launcher en `http://localhost:8001/dev` y usá
   **Demo (algoritmo)**: reutiliza el desafío `demo-sum` y crea un intento nuevo para cada
   ejecución, y abre el IDE con un archivo semilla (inyectado por el launcher, no traído
   de GitHub) para editar, guardar, entregar y ver la nota.
5. Para el flujo de profesor: con `npm run dev:professor` levantado, ingresá directamente
   a `/challenges/practical/authoring`.

Credenciales del mock de auth: **admin@utn.edu.ar / admin123**. El usuario que inicia
sesión en el mock no determina los headers de rol enviados al backend; esos los fija el
perfil (`dev`, `dev:mock` o `dev:professor`).

## Build y verificación

```bash
npm run build   # compila el frontend
npm run verify  # lint, formato y pruebas
```

## Referencia rápida

| Ruta                                                                  | `npm run dev`                                | `npm run dev:mock`               | `npm run dev:professor`       |
| --------------------------------------------------------------------- | -------------------------------------------- | -------------------------------- | ----------------------------- |
| `/api/v1/auth`                                                        | mock `:8001`                                 | mock `:8001`                     | mock `:8001`                  |
| `/api/practical-challenge` (intento, desafío, archivos, sync, submit) | backend `:8086` (`STUDENT`)                  | mock `:8001` → reenvía a `:8086` | backend `:8086` (`PROFESSOR`) |
| `/api/practical-challenge/engine/evaluate` (solo reintento manual)    | backend `:8086`                              | mock `:8001` → reenvía a `:8086` | backend `:8086`               |
| `/api/practical-challenge/attempts/{id}/correction`                   | backend `:8086`                              | mock `:8001` → reenvía a `:8086` | backend `:8086`               |
| `/api/practical-challenge/.../tutor/*`                                | backend `:8086`                              | mock `:8001` (simulado)          | backend `:8086`               |
| `/api/v1/dev/practical-attempt`                                       | llamado directo desde el launcher en `:8001` | igual                            | igual                         |
