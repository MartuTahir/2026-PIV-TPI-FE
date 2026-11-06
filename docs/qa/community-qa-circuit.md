# Community QA circuit

Manual test circuit for `/courses/:cohortId/community`. Each flow lists steps, the expected result, and what to log when it fails.

## 0. Setup

**Accounts** (one cohort, same course):

| Alias     | Role                             | Why                                            |
| --------- | -------------------------------- | ---------------------------------------------- |
| `STU-A`   | STUDENT                          | Main author                                    |
| `STU-B`   | STUDENT                          | Second user (votes, replies, reports)          |
| `MOD`     | STUDENT with `isCohortModerator` | Moderation without professor powers            |
| `PROF`    | PROFESSOR                        | Staff: edit/delete anything, validate, feature |
| `PROF-RO` | PROFESSOR_READ_ONLY              | Must not mutate anything                       |
| `OUT`     | User **not** in the cohort       | Access denial                                  |

Also needed: one cohort with `status: READ_ONLY` (archived), and one forum with several posts (>12 to test paging).

**Tip:** use two browser profiles (A and B) so two sessions run side by side.

**Bug log template** (copy per finding):

```
ID: C-xx   Flow: Fx.y   Account:
Steps:
Expected:
Actual:
Console / network (status + URL):
Severity: blocker | major | minor | cosmetic
```

---

## F1. Access and routing

| #   | Step                                                     | Expected                                                                  |
| --- | -------------------------------------------------------- | ------------------------------------------------------------------------- |
| 1.1 | `STU-A` opens `/courses/<cohort>/community`              | Feed loads, forum selected                                                |
| 1.2 | `OUT` opens the same URL                                 | Redirect to `.../community/access-denied` (or `/courses`), no data leaked |
| 1.3 | Open `/courses/<bad-id>/community`                       | Clean error/denied view, no blank page                                    |
| 1.4 | Open `.../community/moderators` as `PROF`                | Redirects to `moderation?tab=moderadores`                                 |
| 1.5 | `STU-A` (non-moderator) opens `.../community/moderation` | Access-denied view                                                        |
| 1.6 | `PROF-RO` opens `.../community/new`                      | Turned away to the feed (cannot create)                                   |
| 1.7 | Open `.../community/posts/<nonexistent>`                 | Not-found state, not an infinite spinner                                  |
| 1.8 | Reload on a deep URL (`posts/:id`)                       | Same page restored, session kept                                          |
| 1.9 | Browser Back/Forward across feed → post → editor         | Feed filters/page restored (`foro`, `tab`, `q`, `page`)                   |

## F2. Feed: tabs, search, filters, paging

| #    | Step                                                                                     | Expected                                                                                 |
| ---- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 2.1  | Walk every tab: `popular`, `recent`, `answered`, `unanswered`, `featured`, `resolutions` | Each shows only matching posts; URL `?tab=` updates; default (`recent`) leaves URL clean |
| 2.2  | Search a word from a known title                                                         | Filter chip appears; results narrow; chip removable                                      |
| 2.3  | Search with only spaces / special chars (`<script>`, `%`, `"`)                           | No crash, no injection, "no results" state                                               |
| 2.4  | Click a tag on a card                                                                    | Tag filter chip added; combine with search and tab                                       |
| 2.5  | Clear chips one by one, then all                                                         | Feed returns to the unfiltered list                                                      |
| 2.6  | Change page size (10 / 12 / 20) and page                                                 | Counts correct, no duplicated/missing cards between pages                                |
| 2.7  | Go to page 3, then change a filter                                                       | Page resets to 1                                                                         |
| 2.8  | Reload with filters in URL                                                               | Same filters applied                                                                     |
| 2.9  | Empty forum                                                                              | Empty state with a "create question" action (if allowed)                                 |
| 2.10 | Switch forums via the selector                                                           | Feed, URL `?foro=`, and side blocks update together                                      |
| 2.11 | Discovery sections / "Ver todo" (`?browse`)                                              | Opens the full list with no filter                                                       |
| 2.12 | Tag explorer                                                                             | Lists tags; selecting one filters the feed                                               |
| 2.13 | Card status badges: resolved / answered / unanswered; DUPLICATE, LOCKED, CLOSED, hidden  | Each state renders the right badge; hidden shows the notice, not the content             |

## F3. Create a question (`/new`)

| #    | Step                                                                                                    | Expected                                                                     |
| ---- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 3.1  | Happy path: title, markdown body, 1–5 tags, submit                                                      | Redirects to the new thread; appears first in `recent`                       |
| 3.2  | Empty title / empty body                                                                                | Submit blocked, inline errors, focus on first error                          |
| 3.3  | Title of 255 chars vs 256                                                                               | 255 accepted, 256 rejected                                                   |
| 3.4  | Body of 30000 chars vs 30001                                                                            | Same boundary behaviour                                                      |
| 3.5  | 0 tags, 5 tags, 6 tags                                                                                  | 0 and 6 rejected, 5 accepted                                                 |
| 3.6  | Tag edge cases: duplicate (`Angular`/`angular`), trailing comma, leading/trailing spaces, very long tag | Normalized, no empty tag, no duplicates                                      |
| 3.7  | Markdown toolbar: bold, italic, code, link, list, heading                                               | Applies to the selection; preview matches                                    |
| 3.8  | Markdown safety: `<script>`, `<img onerror>`, `javascript:` link, raw HTML                              | Sanitized, nothing executes                                                  |
| 3.9  | External link in markdown                                                                               | Opens in new tab, screen-reader "new tab" notice present but visually hidden |
| 3.10 | Type content then navigate away                                                                         | Unsaved-changes confirm appears; Cancel stays, Confirm leaves                |
| 3.11 | Submit, then Back                                                                                       | No unsaved-changes prompt, no duplicate post                                 |
| 3.12 | Double-click submit quickly                                                                             | One post created                                                             |
| 3.13 | Cut network (DevTools offline) and submit                                                               | Error shown, draft kept, retry works                                         |

## F4. Attachments

| #   | Step                                                     | Expected                                   |
| --- | -------------------------------------------------------- | ------------------------------------------ |
| 4.1 | Upload a PNG, PDF, and a text file                       | Progress shown, thumbnail/preview per type |
| 4.2 | File over 5 MB                                           | `tooLarge` error, others unaffected        |
| 4.3 | Unsupported type (`.exe`, `.zip`)                        | `unsupportedType` error                    |
| 4.4 | 10 files OK, 11th                                        | 11th rejected with `tooMany`               |
| 4.5 | Remove an attachment before submit                       | Gone from the list and from the saved post |
| 4.6 | Open image in the lightbox; close with Esc and click-out | Focus returns to the trigger               |
| 4.7 | Open a PDF in the viewer modal; text file in the preview | Renders; download works                    |
| 4.8 | Upload fails midway (offline)                            | Per-file error, retry possible             |

## F5. Thread page: answers and comments

| #    | Step                                                     | Expected                                                   |
| ---- | -------------------------------------------------------- | ---------------------------------------------------------- |
| 5.1  | `STU-B` posts an answer                                  | Appears, `answersCount` +1 in feed and thread              |
| 5.2  | Empty answer / over-limit answer                         | Blocked with message                                       |
| 5.3  | Comment on the post and on an answer; 1000 chars vs 1001 | 1000 OK, 1001 rejected                                     |
| 5.4  | Author (`STU-A`) accepts an answer                       | Post becomes SOLVED, badge in feed, `hasAcceptedAnswer`    |
| 5.5  | Accept another answer / un-accept                        | Previous one deselected; status reverts correctly          |
| 5.6  | `PROF` validates an answer officially                    | Teacher-validated mark visible to all                      |
| 5.7  | Reactions on post/answers                                | Toggle on/off, counts consistent after reload              |
| 5.8  | Reply while the post is `LOCKED` / `CLOSED`              | Reply control disabled or refused with a clear message     |
| 5.9  | Agent notes (if present)                                 | Each status renders; no raw JSON/keys                      |
| 5.10 | Challenge-resolution post                                | Link to the challenge works; shown under `resolutions` tab |
| 5.11 | Views count                                              | Increments once per visit, not on every re-render          |

## F6. Votes

| #   | Step                                    | Expected                                            |
| --- | --------------------------------------- | --------------------------------------------------- |
| 6.1 | `STU-B` upvotes `STU-A`'s post          | Score +1, button active                             |
| 6.2 | Click same vote again                   | Score back, vote cleared                            |
| 6.3 | Switch up → down                        | Score changes by 2                                  |
| 6.4 | `STU-A` votes own post                  | Refused with the self-vote message, score unchanged |
| 6.5 | Vote on an answer                       | Same rules as post                                  |
| 6.6 | Vote in read-only cohort / as `PROF-RO` | Controls disabled or readable error                 |
| 6.7 | Rapid-click 10 times                    | Final state matches server after reload (no drift)  |
| 6.8 | Vote in session A, reload in session B  | Score and `myVote` consistent                       |

## F7. Edit and delete

| #   | Step                                                        | Expected                                                               |
| --- | ----------------------------------------------------------- | ---------------------------------------------------------------------- |
| 7.1 | Author edits own post (title, body, tags)                   | Saved; "edited" reflected; feed card updated                           |
| 7.2 | `STU-B` tries to edit `STU-A`'s post (URL `posts/:id/edit`) | Blocked by the page                                                    |
| 7.3 | `PROF` edits another user's post                            | Allowed                                                                |
| 7.4 | Author edits a `LOCKED` post                                | Not allowed (staff still can)                                          |
| 7.5 | Author deletes own post                                     | Confirm dialog (destructive style, focus on Cancel); removed from feed |
| 7.6 | Delete an answer / comment                                  | Counts decrement everywhere                                            |
| 7.7 | Open a deleted post by URL                                  | Deleted/hidden state, no content leak                                  |
| 7.8 | Edit an answer you authored vs someone else's               | Only own (or staff)                                                    |

## F8. Reporting

| #   | Step                                                                                   | Expected                                           |
| --- | -------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 8.1 | `STU-B` reports a post (each reason: SPAM, OFFENSIVE, DUPLICATE, INAPPROPRIATE, OTHER) | Modal submits; success toast                       |
| 8.2 | Description of 500 vs 501 chars                                                        | 501 rejected                                       |
| 8.3 | Report own content                                                                     | Report button not shown                            |
| 8.4 | Report the same item twice                                                             | Clear "already reported" handling, not a raw error |
| 8.5 | Report an answer and a comment                                                         | Target type correct in the moderation tray         |
| 8.6 | Cancel the modal with Esc                                                              | Closes, focus returns                              |

## F9. Moderation (`MOD`, `PROF`)

| #    | Step                                                           | Expected                                                                            |
| ---- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 9.1  | Open the tray; filter by status PENDING / RESOLVED / DISMISSED | List and counts match                                                               |
| 9.2  | Resolve a report with notes (500 vs 501 chars)                 | Status changes; leaves PENDING                                                      |
| 9.3  | Dismiss a report                                               | Status DISMISSED                                                                    |
| 9.4  | Hide a post (reason required, 500 max)                         | Card shows hidden notice for students, content visible to staff                     |
| 9.5  | Restore a hidden post                                          | Back to normal everywhere                                                           |
| 9.6  | Close / reopen a post                                          | Status changes, reply rules follow                                                  |
| 9.7  | Lock / unlock a post                                           | Authors can no longer edit while locked                                             |
| 9.8  | Mark duplicate (pick canonical)                                | Card shows DUPLICATE + link to canonical                                            |
| 9.9  | Feature / unfeature                                            | Appears under `featured` tab                                                        |
| 9.10 | Return from moderation action to where you were                | `moderation-return` brings you back to the same filtered view                       |
| 9.11 | Pagination of the tray (10 per page)                           | No repeated/missing rows                                                            |
| 9.12 | Audit tab (needs `canViewAudit`)                               | Every action from 9.2–9.9 appears with actor, reason, time                          |
| 9.13 | `MOD` without audit permission                                 | Audit tab absent, not just empty                                                    |
| 9.14 | Moderators tab: assign (drawer), revoke (confirm), history     | List updates, history records both; revoked user loses tray access on next load     |
| 9.15 | Permissions matrix                                             | For each of the 14 permissions, log which UI control appears or disappears per role |

## F10. Read-only cohort and `PROF-RO`

| #    | Step                                                     | Expected                                                             |
| ---- | -------------------------------------------------------- | -------------------------------------------------------------------- |
| 10.1 | Open the archived cohort community                       | Banner/state shows read-only                                         |
| 10.2 | Try: create, answer, comment, vote, edit, delete, report | All blocked in the UI; none reach the API (check Network)            |
| 10.3 | Same list with `PROF-RO` in an active cohort             | Same blocking                                                        |
| 10.4 | Force a mutation via DevTools (replay a POST)            | Backend refuses (`community-read-only`), UI shows a readable message |

## F11. Cross-cutting checks (run during every flow)

- **Console:** no errors or warnings during any step.
- **Network:** no failed requests, no repeated duplicate GETs on one action, no hardcoded hosts.
- **Loading/empty/error states:** each list shows all three, with a retry on error.
- **Keyboard:** Tab order is logical, modals trap focus and restore it, Esc closes overlays.
- **Screen reader basics:** error regions use `role="alert"`; icon-only buttons have labels.
- **Responsive:** 1440, 1024, 768, 375 px. No overlap, no horizontal scroll, sticky header OK.
- **Theme / zoom:** light and dark, browser zoom 200 %.
- **i18n:** switch language; no raw keys like `community.xxx.yyy` on screen.
- **Time:** relative times ("hace 2 h") correct and update; hover shows absolute date if provided.
- **Two-session sync:** an action in session A shows in session B after reload, with no stale counts.

## Suggested run order

1. F1 (access) → F3 (create) → F5/F6 (reply, vote) with two sessions.
2. F2 (feed) once there is enough data.
3. F4 (attachments), F7 (edit/delete), F8 (report).
4. F9 (moderation) consuming the reports from F8.
5. F10 (read-only) last, then F11 as a sweep.

Record every finding with the bug template above.
