---
name: add-backend-error-messages
description: Add or change the user-facing text of backend error codes in the TPI front (2026-PIV-TPI-FE). Use when a microservice has `code`s without a message, when a user sees an English/raw backend error toast, or when a PR must load the error texts of one service into errors.byCode (es.json / en.json).
---

# Add backend error messages (errors.byCode)

Complements rule 12 of [`AGENTS.md`](../../../AGENTS.md) (i18n). Skillhub: `add-a-backend-error-message-to-the-central-dictionary` (provisional) is the same procedure for any team; `localized-api-error-copy` (provisional) states the general principle of keeping backend text out of the UI.

The front never shows the backend `detail` or `title`, with or without a `code`. It resolves the text from the dictionaries (`resolveErrorMessage`, `src/app/core/models/problem-details.model.ts`, used by the interceptor and by blob downloads):

1. `errors.byCode.<CODE>`
2. field validation only: `errors.validation.byCode.<CODE>` of each item of `errors[]` (see "Field validation" below)
3. `errors.byType.<slug>`
4. `errors.byStatus.<status>` (`5xx` for 500+)
5. `errors.unexpected`

Adding a message for a `code` is a dictionary entry. No TypeScript changes. A new `type` slug is the one case that touches TypeScript: add it to `ErrorTypeSlug` and give it a text in `ERROR_MESSAGES` (it `satisfies` a `Record` over every slug but `validation`, so it does not compile without one) and in `errors.byType` of both dictionaries.

## Field validation

A `400` with `code` `VALIDATION_ERROR` (or type `validation`) carries one item per invalid field in `errors[]`, each with its own field code (`VALIDATION_REQUIRED`, `VALIDATION_TOO_LONG`, `USERS_PASSWORD_MISMATCH`...). Its `detail` (`email: must be a well-formed email address`) names DTO fields in English, so it is not shown:

- The message is one sentence per distinct field code, from `errors.validation.byCode.<CODE>`, followed by `errors.validation.retry`. Field names are left out on purpose.
- With no item whose code has a text, the text of the status is used (`errors.byStatus.400`). `validation` has no agreed text on purpose, so a screen with its own text for the action keeps using it (`ApiError.hidesServerDetail` is `true` for a validation body without `code`).
- Forms mark their own fields from `ApiError.errors` (`field` and `code` of each item), never from the message.
- A new field code is a new entry in `errors.validation.byCode` of both dictionaries, written as _what is wrong_ (the `retry` sentence already says what to do).

## Errors without a `code`

A service that has not migrated sends a body with a `type` (or nothing) and no `code`. Its `detail` is untranslated and may name internals, so it is not shown either:

- With an agreed `type` (`errors.byType.<slug>`) the agreed text is used.
- Otherwise the text of the HTTP status is used (`errors.byStatus.<status>`, then `errors.unexpected`). There is nothing to add to the dictionary for these: the migration of the service (it sending a `code`) is what lets you write a specific text.
- Until the dictionary is loaded, `ApiError.message` is the agreed Spanish text of the type (`ERROR_MESSAGES`) or, without one, `GENERIC_ERROR_MESSAGE` (a mirror of `errors.unexpected` in `es.json`; the spec keeps both equal). This holds with or without a `code`: the `detail` is never the fallback.
- `ApiError.hidesServerDetail` is `true` when the message is a generic stand-in rather than a text for this error (no agreed type, and no `code` or no translation). A screen that has a better text of its own (for example "No se pudo actualizar el desafío") should use it when this is `true`; see `challengeErrorMessage` in `features/challenges/data-access/challenge-error-message.ts`.

## Steps

1. **Find the codes of the service.** Open its enum (`*ErrorCode`, e.g. `NotificationsErrorCode`, `UsersErrorCode`, `MarketErrorCode`). Each constant has a Javadoc that says when it is sent and which `params` it carries. Skip the shared generic codes (`FORBIDDEN`, `NOT_FOUND`, `VALIDATION_*`, ...): the status texts already cover them.
2. **Branch from `develop`.** One PR per service.
3. **Write each message in `src/assets/i18n/es.json` and `en.json`**, under `errors.byCode`, keyed by the code exactly as the service sends it:
   ```json
   "NOTIFICATIONS_CHAT_RATE_LIMITED": "Estás enviando mensajes demasiado rápido. Esperá {{ retryAfterSeconds }} segundos y volvé a intentar."
   ```
   - Both files, same keys, same `{{ params }}`. Params come from the enum Javadoc ("Params: retryAfterSeconds").
   - Never put literal `{{` in a text: the i18n layer reads it as a param.
4. **Check the calls that fail on their own.** If a screen calls an endpoint for its own sake and already absorbs the failure (`catchError(() => of(null))`), pass `{ context: skipErrorToast() }` (it sets `SKIP_ERROR_TOAST`), or the interceptor toasts an error nobody asked for (see `QUIET_FAILURE` in `features/chat/data-access/chat.service.ts`).
5. **Run** `npx ng test --no-watch --include='src/app/core/**/*.spec.ts'`, then `npm run verify` before pushing. Parity of keys and params between es and en is enforced there.

## Show the error on a screen

When a screen shows its own error (a callout, a modal, a toast of its own), pick the text with `userErrorMessage` from `src/app/core/http/user-error-message.ts`. Do not write a new helper per feature:

```ts
readonly errorMessage = computed(() => {
  this.i18n.lang();
  return userErrorMessage(this.error(), this.i18n, this.i18n.t('myFeature.myScreen.loadError'));
});
```

1. A `code` with a text in `errors.byCode` → that text, with its params.
2. An agreed type (`errors.byType`, for example `access-denied`) → its agreed text.
3. Otherwise → the screen text you pass. It says what failed and what to do.

It never returns the backend `detail`, `title` or `message`, nor `Error.message`. When a service loads its codes in `errors.byCode`, every screen that uses it shows them with no code change.

- **Texts per status.** If the screen has a better text for a status (a 409 that explains why an activation is refused), check `errorCodeMessage(error, i18n)` first, then `errorStatus(error)`, and call `userErrorMessage` last. Generic agreed types such as `conflict` would otherwise replace the specific screen text; only a specific `code` should beat it.
- **Read the status with `errorStatus`**, never `error.status` or `error.error`: the interceptor hands an `ApiError` for `problem+json` answers, and it has neither.
- **Never match the English `detail`** to choose a text. Ask the backend for a `code`.
- **Skip the global toast** when the screen already shows the error: pass `{ context: skipErrorToast() }` (`core/interceptors/auth.interceptor.ts`) in the service call, `httpResource` requests included. It applies to every screen that uses that call, so check them all first. Session redirects (401) still happen.
- **Tests:** build the error as the interceptor does, `new ApiError(problem, problemSlug(problem))`, and cover a generic error (screen text), an agreed type (its text) and that the `detail` never shows. In the service spec, assert `options.context.get(SKIP_ERROR_TOAST)`.

## How to write the text

_What happened + why (if known) + what to do next._ Spanish uses voseo.

- Bad: "Ocurrió un error." / "Error 403." / "The caller is not a member of the channel."
- Good: "No sos parte de este chat, así que no podés ver ni enviar mensajes acá. Si creés que es un error, pedile a un docente que te agregue al curso."

Rules:

- No HTTP codes, service names, field names of the database or stack details.
- Do not blame the user; say what they can do.
- If the person cannot fix it (service down), say so and suggest retrying later.
- Do not add `VALIDATION_*` codes to `errors.byCode`: field codes go in `errors.validation.byCode` (see "Field validation").

## Do not

- Do not write error texts inside components or services.
- Do not treat the `error.message` of an error without a `code` as specific: when `error.hidesServerDetail` is `true`, prefer the text of your own screen.
- Do not rename a code in the dictionary: it is the contract with the backend.

## Reference

- Example: the `NOTIFICATIONS_*` block in `errors.byCode` (PR #1142).
- [`AGENTS.md`](../../../AGENTS.md), rule 12 (i18n).
- Code: `src/app/core/models/problem-details.model.ts` (`resolveErrorMessage`), `src/app/core/interceptors/auth.interceptor.ts` (`SKIP_ERROR_TOAST`, `skipErrorToast`), `src/app/core/http/user-error-message.ts` (`userErrorMessage`).
- Tests: `src/app/core/models/problem-details.model.spec.ts` (resolution order, key and param parity).
