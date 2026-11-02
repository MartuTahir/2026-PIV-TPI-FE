# Modo de desarrollo (dev mode)

Este documento explica los perfiles de desarrollo del frontend, por qué existen, qué
alcance tienen y cómo se usan. Es documentación de uso interno del equipo de Tema 05; no
forma parte del código productivo ni del bundle que se despliega.

## Qué es

El frontend se sirve con Angular Dev Server (`ng serve`) y un proxy de desarrollo
(`proxy.conf.json`) que redirige las llamadas `/api/...` a los
microservicios locales. Para poder probar el flujo de desafíos prácticos sin depender de
todos los servicios de la cátedra existen dos perfiles:

- `npm run dev`: proxy por defecto (`proxy.conf.json`), identidad fija de alumno.
- `npm run dev:professor`: mismo proxy que `dev`, pero con identidad fija de profesor.

Los dos comparten el mismo código y el mismo build; lo único que cambia es el destino de
`/api/practical-challenge` y el header de rol que el proxy inyecta en cada request.

## Por qué existe

1. **El tutor externo todavía es un fake.** El backend de Tema 05 expone las rutas del
   tutor, pero el proveedor LLM real aún no está integrado.
2. **No hay todavía autenticación/autorización real por rol.** Para poder probar los
   endpoints protegidos por rol (alumno vs. profesor) sin depender de Tema 01, el proxy
   inyecta un header de rol fijo según el perfil elegido. Esto es lo que separa
   `dev:professor` de los otros dos.

## Los modos

### `npm run dev` (backend real, alumno)

- Proxy por defecto: `/api/practical-challenge` → `http://localhost:8086` (backend real,
  con header fijo `STUDENT`); `/api/users` → `http://localhost:8082` (users-service).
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

### `npm run dev:professor` (backend real, profesor)

- Mismo proxy que `npm run dev`, pero con header fijo `PROFESSOR` en lugar de `STUDENT`.
- Sirve para probar creación y autoría de desafíos en `/challenges/practical/authoring`;
  no está pensado para entregar como alumno.
- Requiere el backend de Tema 05 corriendo en `:8086`, igual que `npm run dev`.

## Alcance

- Solo afecta al dominio de Tema 05 (desafíos prácticos). No cambia producción ni otros
  temas.
- El launcher es herramientas de desarrollo:
  no se importan desde `src/` y no entran al bundle.

## Limitaciones

- Los headers de rol que inyecta el proxy (`STUDENT` / `PROFESSOR`) permiten probar
  endpoints protegidos por rol, pero **no son autenticación ni autorización real** y no
  deben tomarse como medida de seguridad.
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

- Puertos libres: `4200` (FE) y `8086` (BE).

## Cómo se usa

1. Levantá el backend de Tema 05 en `:8086` con su proveedor Git configurado (ver la
   documentación del backend).
2. Elegí el modo:

   ```bash
   npm run dev          # backend real (incluye la evaluación), alumno
   npm run dev:professor # backend real, identidad de profesor
   ```

3. Para el flujo de alumno: iniciá sesión con el usuario real y abrí el desafío desde "Mis intentos" o el hub.
4. Para el flujo de profesor: con `npm run dev:professor` levantado, ingresá directamente
   a `/challenges/practical/authoring`.

El usuario que inicia sesión no determina los headers de rol enviados al backend; esos los fija el
perfil (`dev` o `dev:professor`).

## Build y verificación

```bash
npm run build   # compila el frontend
npm run verify  # lint, formato y pruebas
```

## Referencia rápida

| Ruta                                                                  | `npm run dev`               | `npm run dev:professor`       |
| --------------------------------------------------------------------- | --------------------------- | ----------------------------- |
| `/api/users`                                                          | usuarios `:8082`            | usuarios `:8082`              |
| `/api/practical-challenge` (intento, desafío, archivos, sync, submit) | backend `:8086` (`STUDENT`) | backend `:8086` (`PROFESSOR`) |
| `/api/practical-challenge/engine/evaluate` (solo reintento manual)    | backend `:8086`             | backend `:8086`               |
| `/api/practical-challenge/attempts/{id}/correction`                   | backend `:8086`             | backend `:8086`               |
| `/api/practical-challenge/.../tutor/*`                                | backend `:8086`             | backend `:8086`               |
