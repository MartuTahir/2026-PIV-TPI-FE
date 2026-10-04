# Guía de Uso: Proxy de Desarrollo (`proxy.conf.json`)

En este proyecto **no existe una capa intermedia de BFF**. Para el desarrollo local, el Angular Dev Server utiliza `proxy.conf.json` para redirigir las peticiones HTTP que hace el navegador hacia los microservicios correspondientes.

---

## 🎯 ¿Para qué sirve?

1. **Evita problemas de CORS**: El navegador se comunica siempre con `http://localhost:4200/api/...`. El dev-server de Angular reenvía la petición al backend en el puerto que configures sin que el navegador bloquee la llamada por origen cruzado.
2. **Cumple la Regla de Oro (Prohibido Hardcodear URLs)**: En tu código de Angular siempre llamás a `environment.apiUrl` (`/api`). **Nunca** escribís `http://localhost:8081` ni IPs en los servicios de TypeScript.
3. **Independencia de Equipos**: Permite que un equipo levante **únicamente su propio microservicio** y trabaje en su feature frontend sin tener que levantar el API Gateway ni los otros 11 microservicios de la cátedra.

---

## 🛠️ ¿Cómo usarlo según tu grupo?

Cada grupo tiene asignada una ruta en `proxy.conf.json`. Si tu equipo está desarrollando el microservicio de tu dominio:

1. Abrí `proxy.conf.json` en la raíz del proyecto.
2. Buscá la ruta correspondiente a tu tema (ver tabla abajo).
3. Cambiá el puerto de `"target"` por el puerto donde levantaste tu microservicio local (ejemplo: si tu microservicio de cursos corre en el puerto `8080` o `9001`, poné `"target": "http://localhost:9001"`).
4. Guardá el archivo y reiniciá `npm run dev` (los cambios en `proxy.conf.json` requieren reiniciar el servidor de Angular).

> 💡 **Tip para probar solo**: Si estás en el equipo de **Banco (Tema 08)**, solo levantás tu backend de Banco en tu máquina. Las rutas `/api/v1/bank` y `/api/v1/ledger` irán a tu microservicio. El resto de las rutas del sistema no te molestarán.

---

## 📋 Mapeo de Rutas por Grupo / Microservicio

| Tema        | Dominio / Módulo              | Rutas API configuradas en proxy                                                              | Puerto sugerido                                                          |
| :---------- | :---------------------------- | :------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------- |
| **Tema 01** | **Identidad y Usuarios**      | `/api/users` (sin versión — ver `core/config/api.config.ts`)                                 | `http://localhost:8001`                                                  |
| **Tema 02** | **Cursos y Matrícula**        | `/api/v1/courses`<br>`/api/v1/cohorts`                                                       | `http://localhost:8002`                                                  |
| **Tema 03** | **Motor de Desafíos**         | `/api/v1/challenges`                                                                         | `http://localhost:8003`                                                  |
| **Tema 04** | **Teóricos y Encuestas**      | `/api/theoretical-challenge`<br>`/api/v1/surveys`                                            | `http://localhost:8088`<br>`http://localhost:8004`                       |
| **Tema 05** | **Desafíos Prácticos**        | `/api/v1/practical-challenges`<br>`/api/v1/submissions`                                      | `http://localhost:8005`                                                  |
| **Tema 06** | **Sandbox / Runtime**         | `/api/v1/sandbox`                                                                            | `http://localhost:8006`                                                  |
| **Tema 07** | **Evaluación LLM (Tutor IA)** | `/api/v1/ai-tutor`<br>`/api/v1/ai-eval`                                                      | `http://localhost:8007`                                                  |
| **Tema 08** | **Banco (Gamificación)**      | `/api/v1/bank`<br>`/api/v1/ledger`                                                           | `http://localhost:8008`                                                  |
| **Tema 09** | **Mercado y Subastas**        | `/api/v1/marketplace`<br>`/api/v1/auctions`                                                  | `http://localhost:8009`                                                  |
| **Tema 10** | **Roadmap y Ranking**         | `/api/v1/roadmap`<br>`/api/v1/ranking`                                                       | `http://localhost:8010`                                                  |
| **Tema 11** | **Social y Notificaciones**   | `/api/chat` (módulo chat, puerto 8081)<br>`/api/notifications` (campana, puerto 8080 o 8011) | Chat: `http://localhost:8081`<br>Notificaciones: `http://localhost:8080` |
| **Tema 12** | **Backoffice y Parámetros**   | `/api/administration`<br>`/api/reports`<br>`/api/backoffice`                                 | `http://localhost:8098`                                                  |
| **Global**  | **API Gateway (Fallback)**    | `/api` (cualquier otra ruta)                                                                 | `http://localhost:8080`                                                  |

---

## 🌐 Escenario con API Gateway Completo

Si tenés levantado el ecosistema completo con Docker Compose y el **API Gateway** corriendo en el puerto `:8080`:

- La regla general `"/api"` al final de `proxy.conf.json` captura cualquier endpoint que no hayas configurado explícitamente y lo envía al Gateway en `http://localhost:8080`.
- De esta manera, podés usar el Gateway para todo el sistema excepto para tu microservicio, el cual podés apuntar a tu entorno local para debuggear con breakpoints en tu IDE.

---

## 🔒 Backoffice (Tema 12): jar local vs. instancia compartida

**Jar local (`npm run dev`)**: las reglas del Tema 12 en `proxy.conf.json` apuntan a `localhost:8098`, el puerto de `backoffice-service` en el registry de la plataforma. El micro arranca en `8080` por defecto, así que levantalo con `SERVER_PORT=8098`. Esas reglas mandan headers de identidad fijos (`X-User-Roles: ADMIN`) porque el micro confía en que los puso el Gateway: sirven **solo** para tu jar personal.

**Instancia compartida** (la de la malla del equipo o cualquier despliegue real): usá `proxy.conf.backoffice-gateway.cjs`, que rutea al API Gateway en vez de al micro directo. Iniciás sesión con una cuenta real del Tema 01 y el Gateway inyecta tu identidad; nunca se envían headers de identidad fijos.

Contra el Gateway del tailnet del equipo (requiere tener la máquina unida a `tail767776.ts.net`), desde Git Bash:

```bash
GATEWAY_URL=http://tpi-plataforma.tail767776.ts.net:8080 npx ng serve --port 4200 --proxy-config proxy.conf.backoffice-gateway.cjs
```

Desde PowerShell:

```powershell
$env:GATEWAY_URL="http://tpi-plataforma.tail767776.ts.net:8080"; npx ng serve --port 4200 --proxy-config proxy.conf.backoffice-gateway.cjs
```

---

## 🧪 Probar contra una variante de un backend

Para que tus requests vayan a **tu** versión de un microservicio (levantada junto a la estable) en vez de a la estable:

- **Con `npm run dev` (dev server):** agregá una entrada `headers` a la regla `/api` que apunta al Gateway (no a la regla que apunta a tu micro local, que no pasa por el Gateway y por eso no lee el header) en `proxy.conf.json` (cambio local, no se commitea):

  ```json
  "/api": {
    "target": "http://localhost:8080",
    "headers": { "X-Tpi-Variant": "tu-hint" }
  }
  ```

  `tu-hint` son de 1 a 5 identificadores en minúscula separados por coma (por ejemplo `ramiro` o `ramiro,martina`). Hay que reiniciar el dev server.

- **Con un front que pasa por el borde de la plataforma (local o servidor):** desde una página del mismo origen, en la consola del navegador:

  ```js
  const h = { 'X-Tpi-Variant-Set': '1' };
  fetch('/api/__variant/tu-hint', { method: 'POST', headers: h }); // activa (cookie por 1 hora)
  fetch('/api/__variant/status').then(r => r.text()); // muestra el hint activo
  fetch('/api/__variant/clear', { headers: h }); // lo saca
  ```

  Un link, un formulario o un `GET` no activan la variante, a propósito: el header `X-Tpi-Variant-Set` es la protección.

Sin header ni cookie, siempre te atiende la versión estable. El hint tiene que estar en la lista permitida del gateway.
