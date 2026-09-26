# Modo de desarrollo (dev mode)

Este documento explica los dos perfiles de desarrollo del frontend, por qué existen, qué
alcance tienen y cómo se usan. Es documentación de uso interno del equipo de Tema 05; no
forma parte del código productivo ni del bundle que se despliega.

## Qué es

El frontend se sirve con Angular Dev Server (`ng serve`) y un proxy de desarrollo
(`proxy.conf.json`) que redirige las llamadas `/api/...` a los microservicios locales.
Para poder probar el flujo de desafíos prácticos sin depender de todos los servicios de la
cátedra existen dos perfiles:

- `npm run dev`: proxy por defecto (`proxy.conf.json`).
- `npm run dev:mock`: proxy alternativo (`proxy.conf.mock.cjs`) que apunta la ruta de
  Tema 05 al mock local.

Ambos comparten el mismo código y el mismo build; lo único que cambia es el destino de
`/api/practical-challenge`.

## Por qué existe

1. **Tema 01 (Identidad) todavía no existe.** El login se resuelve con el mock server de
   `mock-server/` en `http://localhost:8001`. `proxy.conf.json` ya apunta `/api/v1/auth`
   a ese puerto, así que el mock de auth es necesario en los dos modos.
2. **El tutor externo todavía es un fake.** El backend de Tema 05 expone las rutas del
   tutor, pero el proveedor LLM real aún no está integrado. El mock permite simular la
   conversación.
3. **El dev-server tiene un único target por ruta.** Como el mock vive en otro puerto
   (`:8001`), para que las respuestas del tutor las sirva el mock hace falta un perfil de
   proxy distinto. De ahí `dev:mock`.

## Los dos modos

### `npm run dev` (backend real)

- Proxy por defecto: `/api/practical-challenge` → `http://localhost:8086` (backend real);
  `/api/v1/auth` → `http://localhost:8001` (mock de auth).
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
- La entrega commitea el snapshot final y congela el intento; a continuación el frontend
  dispara la evaluación (`POST /engine/evaluate`) y consulta la nota en
  `GET /attempts/{id}/correction` hasta que llega un estado final.
- Requiere el backend de Tema 05 corriendo en `:8086` con proveedor Git configurado.

### `npm run dev:mock` (tutor simulado)

- Proxy alternativo: copia el de `npm run dev` pero apunta `/api/practical-challenge` a
  `http://localhost:8001` (mock).
- El mock reemplaza **únicamente** las respuestas del tutor; reenvía todo lo demás
  (intento, desafío, archivos del workspace, guardado, entrega, evaluación y corrección)
  al backend real en `:8086`.
- Abre el IDE con la misma semilla del launcher (contenido simulado, no de GitHub).
- Permite recorrer el flujo completo incluida la evaluación real, con el tutor simulado.
- Requiere el backend de Tema 05 corriendo en `:8086` (el mock le reenvía las requests).

## Alcance

- Solo afecta al dominio de Tema 05 (desafíos prácticos). No cambia producción ni otros
  temas.
- `proxy.conf.mock.cjs`, `mock-server/` y el launcher son herramientas de desarrollo:
  no se importan desde `src/` y no entran al bundle.

## Limitaciones

- En `dev:mock` las respuestas del tutor son simuladas; no validan el contrato real con el
  LLM externo.
- La nota y el feedback dependen de que el motor de evaluación tenga un sandbox alcanzable;
  si no, la corrección queda `PARTIAL_PENDING` o `ERROR` y el panel lo refleja.
- El login siempre pasa por el mock de auth (Tema 01 pendiente).
- Los desafíos e intentos que crea el launcher son descartables.
- El contenido que se ve en el IDE es una semilla del launcher, no contenido real del
  desafío en GitHub.

## Cómo se usa

1. Levantá el backend de Tema 05 en `:8086` con su proveedor Git configurado (ver la
   documentación del backend).
2. En otra terminal, levantá el mock de auth (necesario en ambos modos):

   ```bash
   npm run mock:auth
   ```

3. Elegí el modo:

   ```bash
   npm run dev        # backend real (incluye la evaluación)
   npm run dev:mock   # tutor simulado, resto contra el backend real
   ```

4. Abrí el launcher en `http://localhost:8001/dev` y usá **Demo (algoritmo)**: crea (o
   reutiliza) el desafío `demo-sum` y el intento, y abre el IDE con un archivo semilla
   (inyectado por el launcher, no traído de GitHub) para editar, guardar, entregar y ver
   la nota.

Credenciales del mock de auth: **admin@utn.edu.ar / admin123**.

## Referencia rápida

| Ruta                                                                  | `npm run dev`   | `npm run dev:mock`               |
| --------------------------------------------------------------------- | --------------- | -------------------------------- |
| `/api/v1/auth`                                                        | mock `:8001`    | mock `:8001`                     |
| `/api/practical-challenge` (intento, desafío, archivos, sync, submit) | backend `:8086` | mock `:8001` → reenvía a `:8086` |
| `/api/practical-challenge/engine/evaluate`                            | backend `:8086` | mock `:8001` → reenvía a `:8086` |
| `/api/practical-challenge/attempts/{id}/correction`                   | backend `:8086` | mock `:8001` → reenvía a `:8086` |
| `/api/practical-challenge/.../tutor/*`                                | backend `:8086` | mock `:8001` (simulado)          |
