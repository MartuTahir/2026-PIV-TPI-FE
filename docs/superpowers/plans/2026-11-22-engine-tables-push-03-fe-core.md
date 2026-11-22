# Engine tables push — Plan 03: FE core realtime (shared stream + resource invalidation)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> **Execution in this project:** each task is delegated to the AGY agent CLI through Orca. The orchestrator reviews the diff and re-runs the task's targeted specs before the next task starts.

**Goal:** One SSE connection per tab owned by `core/realtime`, shared by the notification bell and a new `ResourceInvalidationService` that lets a page say "reload me when `course-attempts` of this course changes". No table is changed in this plan.

**Architecture:** `NotificationStreamService` (root) owns and ref-counts the `EventSource` to `/api/notifications/stream`, keeps a registry of named-event listeners and open callbacks, and re-attaches them when the source is recreated. `NotificationsService` stops creating its own `EventSource` and delegates to it with the same public API. `ResourceInvalidationService` (root) listens to `RESOURCE_CHANGED`, matches `{resource, scope}` against registered watchers, debounces per watcher, replays every watcher once on reconnect, and cleans up through `DestroyRef` like `pollEvery`.

**Tech Stack:** Angular 22 standalone, zoneless, signals, `inject()`, Vitest through `@angular/build:unit-test`.

**Spec:** `docs/superpowers/specs/2026-11-22-engine-tables-push-pagination-design.md`, section 4. Backend contract: 2026-P4-BE/tpi-notifications#462 (`RESOURCE_CHANGED`, data `{"resource":"course-attempts","scope":{"course_id":"…","challenge_id":"…"}}`).

## Global Constraints

- Repo `C:\Users\nutel\Desktop\Universidad\Progra-IV\TPI\2026-PIV-TPI-FE`. Read `AGENTS.md` first (FORBIDDEN list). Branch from `develop`: `feature/realtime-resource-invalidation`. Never commit on `develop`. Never `--no-verify` / `HUSKY=0`. Never run `ng build`.
- Conventional commits; **no `Co-Authored-By` or AI attribution** (`scripts/harness/commit-msg.mjs` rejects them).
- DI with `inject()` only; `signal()`/`computed()` fields `readonly`; no `BehaviorSubject`; no `console.log` (use `LoggerService` if logging is needed); English code/comments; kebab-case files; specs next to the implementation; import order Angular → third-party → `@2026-p4-fe/ui` → `core` → relative.
- New folder `src/app/core/realtime/`. The token `NOTIFICATION_EVENT_SOURCE_FACTORY` and type `NotificationEventSourceFactory` move there **unchanged** (same name, same signature `(url: string, withCredentials: boolean) => EventSource`, `providedIn: 'root'`, inline factory); `features/notifications/data-access/services/notifications.service.ts` re-exports both so every existing spec keeps compiling.
- Stream URL constant stays `'/api/notifications/stream'`, opened with credentials.
- Event name `RESOURCE_CHANGED`. Resource name `course-attempts`. Debounce `500` ms per watcher. Scope keys after camelCase conversion: `courseId`, `challengeId`.
- Targeted spec command: `npx ng test --no-watch --include=<path>` (path relative to repo root; file or folder). Lint while iterating: `npm run check:fast`.

## Review Focus

1. **Bell regression:** the bell must keep receiving `NOTIFICATION_*` events, unread counts and `streamOpens` exactly as today, with one connection shared with the invalidation service. Task 2 runs every existing stream-related spec unchanged (except the documented `main-layout` poke).
2. **Listener registered before the source exists, or after the source was closed and reopened** must still receive events. Task 1 tests `deliversToListenersRegisteredBeforeConnect`, `keepsListenersAcrossFullDisconnectAndReconnect`.
3. **Burst of events (exam start)** must cause one reload per watcher, not one per event. Task 3 `coalescesABurstIntoOneReload`.
4. **Page destroyed while a debounced reload is pending** must not reload a dead page, and must release the stream. Task 3 `destroyCancelsPendingReloadAndReleasesStream`.
5. **Malformed or foreign payloads** (`RESOURCE_CHANGED` without data, invalid JSON, other resource) are ignored without errors. Task 3 `ignoresMalformedPayloads`, `ignoresOtherResourcesAndScopes`.

---

### Task 1: `NotificationStreamService` (core/realtime)

**Files:**
- Create: `src/app/core/realtime/notification-stream.service.ts`
- Create: `src/app/core/realtime/notification-stream.service.spec.ts` (fake `EventSource` modeled on `notifications.service.spec.ts:38-72`, extended with `onopen` driving)

**Interfaces (Produces):**
```ts
export type NotificationEventSourceFactory = (url: string, withCredentials: boolean) => EventSource;
export const NOTIFICATION_EVENT_SOURCE_FACTORY: InjectionToken<NotificationEventSourceFactory>;
export const NOTIFICATION_STREAM_URL = '/api/notifications/stream';

@Injectable({ providedIn: 'root' })
export class NotificationStreamService {
  readonly opens: Signal<number>;                 // increments on every onopen (first + reconnections)
  connect(): EventSource;                         // ref-counted; creates the source on the first consumer
  disconnect(): void;                             // ref-counted; closes and drops the source at 0
  on(type: string, listener: (data: string) => void): () => void; // named SSE event; 'message' = unnamed events
  onOpen(listener: (openCount: number) => void): () => void;     // called on every onopen with the new count
}
```
- Unnamed events go through `source.onmessage` (the existing fakes only drive `onmessage` for unnamed events). Named events go through one `addEventListener(type, …)` per type per source, attached when the source is created and when a new type is registered while open. Listener data is `String(event.data)` (same as today's `readEventData`).

- [ ] **Step 1: Failing specs:**
  - `opensOneCredentialedStreamForManyConsumers` — two `connect()` → factory called once with (`/api/notifications/stream`, `true`).
  - `closesOnlyOnLastDisconnect`.
  - `deliversNamedEventsToListeners` and `deliversToListenersRegisteredBeforeConnect`.
  - `deliversUnnamedMessagesToMessageListeners`.
  - `stopsDeliveringAfterUnsubscribe`.
  - `countsOpensAndNotifiesOpenListeners` — two `onopen` → `opens()` is 2, `onOpen` listener got 1 then 2.
  - `keepsListenersAcrossFullDisconnectAndReconnect` — disconnect to 0, connect again → new source, same listeners receive.
- [ ] **Step 2: Run** `npx ng test --no-watch --include=src/app/core/realtime/notification-stream.service.spec.ts` → FAIL.
- [ ] **Step 3: Implement** with `inject(NOTIFICATION_EVENT_SOURCE_FACTORY)`, a `readonly` private `signal(0)` exposed via `.asReadonly()`, `Map<string, Set<listener>>` registry.
- [ ] **Step 4: Run** same command → PASS. `npm run check:fast` → clean.
- [ ] **Step 5: Commit** `feat(core): add shared notification stream service`

---

### Task 2: `NotificationsService` delegates to the shared stream

**Files:**
- Modify: `src/app/features/notifications/data-access/services/notifications.service.ts` (:18, :33-48, :105, :114-136, :294-328): remove own `EventSource` creation, token definition (re-export it from core), ref count and `streamOpensState`.
- Modify only if needed to compile/pass: `src/app/core/layout/main-layout/main-layout.component.spec.ts:387-389` (it pokes the private `streamOpensState`; drive `onopen` on the fake source instead).

**Interfaces:**
- Consumes: `NotificationStreamService` (Task 1).
- Keeps, unchanged for callers: `connectStream(): EventSource`, `disconnectStream(): void`, `readonly streamOpens: Signal<number>` (now `= inject(NotificationStreamService).opens`), the three `NOTIFICATION_*` handlers and unnamed-message handling through `consumeStreamData`.
- Listener registration: on the first `connectStream()`, register once (private flag) one `on(type, consumeStreamData)` per `STREAM_EVENT_TYPES` and one `on('message', consumeStreamData)`.

- [ ] **Step 1:** Run the existing suite first to record the baseline: `npx ng test --no-watch --include=src/app/features/notifications --include=src/app/core/layout` → note counts.
- [ ] **Step 2: Implement** the delegation.
- [ ] **Step 3: Run** `npx ng test --no-watch --include=src/app/features/notifications --include=src/app/core/layout --include=src/app/core/realtime` → same counts as baseline + Task 1, all PASS. No existing assertion may be weakened; the only allowed spec edit is the `main-layout` poke.
- [ ] **Step 4:** `npm run check:fast` → clean.
- [ ] **Step 5: Commit** `refactor(notifications): share the stream through core realtime`

---

### Task 3: `ResourceInvalidationService`

**Files:**
- Create: `src/app/core/realtime/resource-invalidation.service.ts`
- Create: `src/app/core/realtime/resource-invalidation.service.spec.ts` (pattern: `src/app/core/utils/poll-every.spec.ts` — `TestBed.runInInjectionContext`, `TestBed.resetTestingModule()` for destroy, `vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })`)

**Interfaces (Produces):**
```ts
export const RESOURCE_CHANGED_EVENT = 'RESOURCE_CHANGED';
export const INVALIDATION_DEBOUNCE_MS = 500;
export type InvalidationResource = 'course-attempts';
export type InvalidationScope = Readonly<Record<string, string>>; // camelCase keys, e.g. { courseId, challengeId }

export interface WatchOptions { readonly injector?: Injector; }

@Injectable({ providedIn: 'root' })
export class ResourceInvalidationService {
  watch(resource: InvalidationResource, scope: InvalidationScope | (() => InvalidationScope | null),
        onChange: () => void, options?: WatchOptions): () => void;
}
```
- `scope` may be a function so pages can pass signal-derived ids; it is read at match time; `null` means "not ready, ignore events".
- Matching: event `resource` equals the watcher's and every key of the watcher scope equals the event scope value (`{ courseId }` matches any `challengeId` of that course).
- Payload: `transformKeys(JSON.parse(data), snakeToCamel)` from `core/utils/case-converter.util`; anything unparsable or without `resource` is ignored silently.
- Each watcher has its own debounce timer (`INVALIDATION_DEBOUNCE_MS`); a burst produces one `onChange`.
- On `onOpen(count)` with `count > 1`: schedule every watcher (debounced) once.
- Lifecycle like `pollEvery`: `assertInInjectionContext(watch)` unless `options.injector`; first watcher calls `stream.connect()`, last unwatch calls `stream.disconnect()`; `DestroyRef.onDestroy` unwatches and clears the pending timer; the returned function does the same.

- [ ] **Step 1: Failing specs:** `reloadsAfterDebounceOnMatchingEvent`, `matchesACourseWatcherForAnyChallenge`, `ignoresOtherResourcesAndScopes`, `waitsWhileScopeIsNotReady`, `coalescesABurstIntoOneReload`, `replaysEveryWatcherOnceOnReconnect`, `doesNotReplayOnFirstOpen`, `ignoresMalformedPayloads`, `destroyCancelsPendingReloadAndReleasesStream`, `stopFunctionUnwatches`, `throwsOutsideInjectionContextWithoutInjector`, `acceptsAnExplicitInjector`.
- [ ] **Step 2: Run** `npx ng test --no-watch --include=src/app/core/realtime/resource-invalidation.service.spec.ts` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx ng test --no-watch --include=src/app/core/realtime` → PASS. `npm run check:fast` → clean.
- [ ] **Step 5: Commit** `feat(core): add resource invalidation service over the notification stream`

---

### Task 4: Repo wrap-up (orchestrator)

- [ ] Commit the design and plan docs in the same branch: `docs/superpowers/specs/2026-11-22-engine-tables-push-pagination-design.md` and `docs/superpowers/plans/2026-11-22-engine-tables-push-0*.md` → `docs: add engine tables push design and plans`. (Do not add `qa-motor-desafios.txt`.)
- [ ] Targeted specs again: `npx ng test --no-watch --include=src/app/core/realtime --include=src/app/features/notifications --include=src/app/core/layout`.
- [ ] Fresh-context review of `develop...HEAD`.
- [ ] Push (pre-push runs `npm run verify`), draft PR to `develop`: why / how / tests / redeploy note ("FE can ship any time: with no `RESOURCE_CHANGED` from the backend nothing watches yet; tables start using it in Plan 05").
- [ ] Ask the user for review before Plan 04 (engine pagination).
