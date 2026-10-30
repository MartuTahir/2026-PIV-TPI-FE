# Notifications & Chat UX/UI Sanitization Guide

> **Context:** Guidelines and resolution criteria for preventing internal backend technical details, raw errors, and UUIDs from leaking into user-facing interfaces across the Notifications and Chat features in `2026-PIV-TPI-FE`.

---

## 1. Principles

1. **Never expose raw backend errors in UI controls:**
   - Backend `detail`, `title`, or unvetted `message` fields must never be passed directly to toasts, modals, or inline callouts.
   - Any API error must be resolved through the centralized dictionary via `userErrorMessage()` or explicit `this.i18n.t(...)` keys.

2. **Zero UUID or technical ID fallbacks in visual components:**
   - Visual components, avatares, and accessible labels must never use `userId`, `chatId`, or arbitrary UUIDs as a fallback when an entity's name is missing or pending resolution.
   - Fallbacks must use localized placeholders such as `chat.panel.unknownPerson` ("Persona" / "Person").

3. **Keep status indicators clean of internal numeric IDs:**
   - Integration status labels (such as Telegram or Discord account linking) should display clean, friendly state indicators ("Vinculado" / "Linked"), omitting raw internal network IDs or masked chat IDs from badges.

4. **Human-oriented copy over backend jargon:**
   - Avoid exposing backend-internal concepts or developer jargon (e.g., "bind-code") in user-facing buttons, toasts, and guides.
   - Prefer natural, descriptive phrasing (e.g., "código de vinculación" in Spanish, "link code" in English).

---

## 2. Implementation Patterns & Anti-Patterns

### A. Error Handling in Component Actions

#### ❌ Anti-Pattern (Raw `detail` dump)

```typescript
error: (error: unknown) => {
  const detail = (error as any)?.error?.detail;
  this.toast.error(detail ?? this.i18n.t('myFeature.genericError'));
};
```

#### ✅ Correct Pattern (Localized error resolution)

```typescript
error: () => {
  this.toast.error(this.i18n.t('notifications.personalPreferences.errorGeneratingDiscord'));
};
```

Or, when specific backend error codes need fine-grained resolution:

```typescript
error: (error: unknown) => {
  const message = userErrorMessage(
    error,
    this.i18n,
    this.i18n.t('chat.firstMessage.errors.generic'),
  );
  this.toast.error(message);
};
```

---

### B. Avatar & Mini-Profile Names

#### ❌ Anti-Pattern (UUID as fallback accessible name)

```html
<!-- Exposes raw UUID to screen readers and avatar initials -->
<generic-avatar size="md" [name]="person.name || person.userId" />

<app-user-mini-profile [userId]="userId" [name]="heading() || userId"></app-user-mini-profile>
```

#### ✅ Correct Pattern (Localized fallback)

```html
<generic-avatar
  size="md"
  [name]="person.name || ('chat.panel.unknownPerson' | t)"
  aria-hidden="true"
/>

<app-user-mini-profile
  [userId]="userId"
  [name]="heading() || ('chat.panel.unknownPerson' | t)"
></app-user-mini-profile>
```

---

### C. Integration Status Badges

#### ❌ Anti-Pattern (Interpolating internal chat ID)

```html
@if (isTelegramLinked()) { {{ 'notifications.personalPreferences.telegram.linked' | t }} @if
(telegramChatIdMasked(); as chatId) {
<span class="integration-detail">· {{ chatId }}</span>
} }
```

#### ✅ Correct Pattern (Clean state indicator)

```html
@if (isTelegramLinked()) { {{ 'notifications.personalPreferences.telegram.linked' | t }} } @else {
{{ 'notifications.personalPreferences.telegram.unlinked' | t }} }
```

---

## 3. Checklist for New Chat / Notification Features

- [ ] Does any template display or fallback to a raw UUID or database ID?
- [ ] Are error toasts and notifications strictly sourced from `i18n.t(...)` or `userErrorMessage()`?
- [ ] Do dictionary entries use human-oriented, domain terminology in both `es.json` and `en.json`?
- [ ] Does `npm run check:fast` pass without Prettier, ESLint, or token violations?
