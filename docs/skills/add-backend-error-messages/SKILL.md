---
name: add-backend-error-messages
description: Add or change the user-facing text of backend error codes in the TPI front (2026-PIV-TPI-FE). Use when a microservice has `code`s without a message, when a user sees an English/raw backend error toast, or when a PR must load the error texts of one service into errors.byCode (es.json / en.json).
---

# Add backend error messages (errors.byCode)

Complements rule 12 of [`AGENTS.md`](../../../AGENTS.md) (i18n). Skillhub: `add-a-backend-error-message-to-the-central-dictionary` (provisional) is the same procedure for any team; `localized-api-error-copy` (provisional) states the general principle of keeping backend text out of the UI.

The front does not show the backend `detail`, with or without a `code`. There are two exceptions, both on purpose: field validation (the `detail` names the field) and an error that carries a `code` while the dictionary has not loaded yet (a short window at startup; see "Errors without a `code`" below). It resolves the text from the dictionaries (`resolveErrorMessage`, `src/app/core/models/problem-details.model.ts`):

1. `errors.byCode.<CODE>`
2. `errors.byType.<slug>`
3. `errors.byStatus.<status>` (`5xx` for 500+)
4. `errors.unexpected`

Adding a message is a dictionary entry. No TypeScript changes.

## Errors without a `code`

A service that has not migrated sends a body with a `type` (or nothing) and no `code`. Its `detail` is untranslated and may name internals, so it is not shown either:

- With an agreed `type` (`errors.byType.<slug>`) the agreed text is used.
- Otherwise the text of the HTTP status is used (`errors.byStatus.<status>`, then `errors.unexpected`). There is nothing to add to the dictionary for these: the migration of the service (it sending a `code`) is what lets you write a specific text.
- Until the dictionary is loaded, `ApiError.message` of an error without a `code` is `GENERIC_ERROR_MESSAGE` (a mirror of `errors.unexpected` in `es.json`; the spec keeps both equal). An error that carries a `code` keeps its `detail` in that window, as it did before: it is a known gap, not a text to rely on, and nothing should show `error.message` before the dictionary is ready.
- Field validation is the exception: it keeps the server `detail` because it names the field.
- `ApiError.hidesServerDetail` is `true` when the message stands in for a backend text that was left out. A screen that has a better text of its own (for example "No se pudo actualizar el desafío") should use it when this is `true`; see `challengeErrorMessage` in `features/challenges/data-access/challenge-error-message.ts`.

## Steps

1. **Find the codes of the service.** Open its enum (`*ErrorCode`, e.g. `NotificationsErrorCode`, `UsersErrorCode`, `MarketErrorCode`). Each constant has a Javadoc that says when it is sent and which `params` it carries. Skip the shared generic codes (`FORBIDDEN`, `NOT_FOUND`, `VALIDATION_*`, ...): the status texts already cover them.
2. **Branch from `develop`.** One PR per service.
3. **Write each message in `src/assets/i18n/es.json` and `en.json`**, under `errors.byCode`, keyed by the code exactly as the service sends it:
   ```json
   "NOTIFICATIONS_CHAT_RATE_LIMITED": "Estás enviando mensajes demasiado rápido. Esperá {{ retryAfterSeconds }} segundos y volvé a intentar."
   ```
   - Both files, same keys, same `{{ params }}`. Params come from the enum Javadoc ("Params: retryAfterSeconds").
   - Never put literal `{{` in a text: the i18n layer reads it as a param.
4. **Check the calls that fail on their own.** If a screen calls an endpoint for its own sake and already absorbs the failure (`catchError(() => of(null))`), pass `SKIP_ERROR_TOAST` in the request context, or the interceptor toasts an error nobody asked for (see `QUIET_FAILURE` in `features/chat/data-access/chat.service.ts`).
5. **Run** `npx ng test --no-watch --include='src/app/core/**/*.spec.ts'`, then `npm run verify` before pushing. Parity of keys and params between es and en is enforced there.

## How to write the text

_What happened + why (if known) + what to do next._ Spanish uses voseo.

- Bad: "Ocurrió un error." / "Error 403." / "The caller is not a member of the channel."
- Good: "No sos parte de este chat, así que no podés ver ni enviar mensajes acá. Si creés que es un error, pedile a un docente que te agregue al curso."

Rules:

- No HTTP codes, service names, field names of the database or stack details.
- Do not blame the user; say what they can do.
- If the person cannot fix it (service down), say so and suggest retrying later.
- Field validation keeps the server `detail` on purpose (it names the field); do not add `VALIDATION_*` codes.

## Do not

- Do not write error texts inside components or services.
- Do not treat the `error.message` of an error without a `code` as specific: when `error.hidesServerDetail` is `true`, prefer the text of your own screen.
- Do not rename a code in the dictionary: it is the contract with the backend.

## Reference

- Example: the `NOTIFICATIONS_*` block in `errors.byCode` (PR #1142).
- [`AGENTS.md`](../../../AGENTS.md), rule 12 (i18n).
- Code: `src/app/core/models/problem-details.model.ts` (`resolveErrorMessage`), `src/app/core/interceptors/auth.interceptor.ts`.
- Tests: `src/app/core/models/problem-details.model.spec.ts` (resolution order, key and param parity).
