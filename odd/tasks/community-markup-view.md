# community-markup-view

Objective: render community content (questions, answers, comments) with the kit's `generic-markup-view` (single platform renderer), put the community editors back on the kit's write/preview tabs instead of the WYSIWYG variant of #2293, and let authors pick the content format (Markdown or HTML for posts and answers, Markdown for comments).
Branch: `feature/community-markup-view` (from `origin/develop`). Delivery: single PR, merged after the backend one. Test runner: `npm run test` (Vitest via `ng test`).
Backend change: `tpi-community`, branch `feature/tema-14-content-format` (migration `V22__content_format.sql`; issue pending). Spec of both sides: "Formato de contenido en Comunidad".

## Specs

- **S1**: Community content (question, answers, comments, agent note, editor preview, challenge statement) is rendered by `generic-markup-view`, so the platform has one renderer for it. The kit already shows raw HTML as text in Markdown, draws only a closed list of tags in HTML (no styles, images become links, no scripts or iframes), marks external links (new tab, `noopener`, visible label), shifts headings, renders GFM tables, draws every code block with `generic-code-block` and falls back to plain text above its parse-cost limits.
- **S2**: `CommunityMarkdownComponent` keeps `source`, `topHeadingLevel` and `asDocument`, and gains `format` (`'markdown' | 'html' | 'text'`, default `'markdown'`), so its callers keep working without edits: agent note and the challenges `evidence-challenge-info` stay Markdown. `asDocument` maps to `lineBreaks="soft"`, otherwise `"hard"`.
- **S3**: The editors of questions, resolutions, answers (new and edit) and comments use `generic-markdown-editor` with the `tabs` variant through one wrapper, `app-community-content-editor`. The preview projects `<app-community-markdown>` with the selected format and the same heading level the published content uses (2 for posts, 3 for answers, 4 for comments), so the preview equals what will be published.
- **S4**: Posts and answers carry `contentFormat` (`MARKDOWN` default, or `HTML`), chosen with a `generic-segmented` Markdown / HTML selector. Comments carry `contentFormat` too: new ones are `MARKDOWN`, existing ones are `TEXT` and are shown as typed (a `*` or `#` keeps its look). The body field names do not change (`contentMarkdown`, `contentText`); the format says how to read them. A missing or `null` format reads as `MARKDOWN` for posts and answers and as `TEXT` for comments.
- **S5**: The formatting toolbar deleted in `6c9d9b261f` (Bold, Italic, Code, Link, List, Heading, Quote; Ctrl/Cmd+B, I, K; Alt+F10) is back as `app-markdown-toolbar`, adapted to the kit editor's textarea. It sits in one format bar joined to the top of the textarea: the buttons on the left, only in Markdown mode on the Write tab, and the Markdown / HTML selector on the right (Markdown by default). In HTML mode the buttons go away and an info button next to the selector says that only a safe subset of HTML is shown, so switching never moves the field.
- **S6**: `community` no longer imports `data-access/markdown-renderer.ts`. The file stays because courses still imports it, and `renderMarkdown` is marked `@deprecated` pointing to `generic-markup-view`.

## Decisions

- **D1, render with the kit's `generic-markup-view`.** The kit owns the sanitization, link policy, tables, code blocks and parse limits, and it is the format the other teams will converge on. Keeping a second renderer in `features/community` (marked + DOMPurify + `[innerHTML]`) duplicated that policy and had to be kept in step with it.
- **D2, tabs with preview instead of WYSIWYG.** The WYSIWYG variant converts pasted HTML into formatting, so pasted code is turned into formatting and the tags are lost, and it has no preview. The tabs variant keeps what the author typed byte for byte, and the preview goes through the same component as the thread.
- **D3, the format is selectable and stored (supersedes the earlier "pasted HTML shows as code" decision).** The first version of this change kept the stored format as Markdown only, so HTML pasted into a post was shown as text. That is now the behavior of the `MARKDOWN` format only: an author who wants formatted HTML picks `HTML`, and the kit's closed tag list applies. Existing posts and answers are `MARKDOWN`, existing comments are `TEXT`, so nothing changes for them.
- **D4, one editor wrapper.** `app-community-content-editor` holds the format bar (toolbar and selector), the HTML info button and the kit editor, because four places need the same thing (post editor, new answer, edit answer, comment). It exposes `value`, `format`, `allowHtml` (off for comments), `focus()` and `showWrite()`.
- **D5, how the toolbar reaches the kit textarea.** The kit editor has no toolbar slot and exposes the id of its textarea (`GenericMarkdownEditor.textareaId`). The toolbar receives that id (`[textareaId]="editor.textareaId"`), edits the element with `document.getElementById`, and fires an `input` event so the kit's own handler updates the value. The shortcuts are caught by a `keydown` host listener of the wrapper that only reacts when the event target is that textarea. No kit fork. To place the bar between the tabs and the textarea, the wrapper lays out the kit editor host and its field box with `display: contents` (through `::ng-deep`, as other screens of the repo do) and orders the pieces with `order`: label, tabs, format bar, panel, foot. The DOM order inside the kit does not change, so the label still names the textarea and the tabs still control their panels. This goes away when the kit offers a toolbar slot.
- **D6, the format travels with the body.** On edit, `contentFormat` is sent whenever the body is sent, and a format change alone sends the body too, so a text is never read in a format it was not written in. An edit starts from the stored format, which the author may change. A body the person may not edit keeps its format.
- **D7, comments are Markdown only.** The comment composer has no format selector and sends `contentFormat: 'MARKDOWN'`. There is no comment edit in the frontend today; when it exists, an old `TEXT` comment is loaded as text and saved as `MARKDOWN` (the backend rule).
- **D8, counter and tab texts** stay in `community.richEditor.counter.*` and `community.richEditor.tabs.*`; the toolbar (`community.richEditor.toolbar.*`) and selector (`community.richEditor.format.*`) texts are new (es, en, pt). A body with an error is focused after switching to the write tab, because the textarea is hidden on the preview tab.
- **D9, the old renderer is deprecated, not removed.** `data-access/markdown-renderer.ts` (and its spec) stays for the two courses importers listed below.
- **D10, defensive reading and optimistic updates.** The thread keeps the format that was sent when a response does not echo it (new answer, edited answer, new comment), so what appears right after saving is read in the right format.

## Behavior changes to know

- A post or answer can be published as HTML. Only the kit's closed tag list is drawn: tables, lists, headings, code, links, quotes and a few inline tags; styles, scripts, iframes and event handlers are dropped and images become links.
- In `MARKDOWN`, raw HTML is shown as visible text and a fenced block (` ```html `) is a code block, as before.
- Comments now go through the same renderer: `TEXT` comments look as before, new comments accept Markdown, have write/preview tabs and a toolbar, and are limited to 1000 characters with a visible counter and an error when exceeded.
- The visual scale of headings, lists, quotes, tables and inline code comes from the kit (`markup-view.css`). Only the document headings and line height remain in `community-markdown.component.css`.
- External links carry `rel="noopener noreferrer nofollow ugc"`.
- A body past the kit limits is shown as plain text. The `fallback` output of the kit view is not surfaced.
- The mock server (`mock-server/community-api.mjs`) accepts and returns `content_format` for posts, answers and comments, answers 422 to a format outside the list, and now has PATCH routes for posts and answers and POST routes for comments.

## Tasks

| ID  | Specs  | Route                         | Status                | Evidence                                                                                        |
| --- | ------ | ----------------------------- | --------------------- | ----------------------------------------------------------------------------------------------- |
| T1  | S1, S2 | delegated direct (one writer) | written, not verified | `community-markdown.component.{ts,html,css}`, spec with `html`, `text` and GFM table            |
| T2  | S6     | delegated direct              | written, not verified | `@deprecated` on `renderMarkdown`, `agent-note` uses `GenericMarkupHeadingLevel`                |
| T3  | S3     | delegated direct              | written, not verified | `community-content-editor`, `post-editor`, `thread-page` templates, i18n es/en/pt, editor specs |
| T4  | S4     | delegated direct              | written, not verified | models, `content-format.ts`, service, `thread-moderation`, mock server and their specs          |
| T5  | S5     | delegated direct              | written, not verified | `markdown-toolbar` and `markdown-format` restored from `6c9d9b261f^`, adapted keys and specs    |
| T6  | S3, S4 | delegated direct              | written, not verified | `comment-thread` uses the editor and `app-community-markdown`, specs for TEXT vs MARKDOWN       |

Verification (lint, unit tests, build) is pending: the user approves each run separately. The mock server spec (`node --test mock-server/community-api.spec.mjs`) passes except `GET /api/course/course-cohorts/:id/membership`, which also fails on `origin/develop`.

## Follow-up (not in this change)

- **Courses.** `features/courses/ui/section-markdown` and `features/courses/ui/content-preview` still import the deprecated `renderMarkdown`. Moving them to `generic-markup-view` is a task for the courses team.
- **Challenges.** `practical-challenges/ui/markdown-viewer` has its own `markdown-renderer.ts`; `evidence-challenge-info` renders the statement through `app-community-markdown` and follows this change with no edit.
- **Removal.** When courses stops importing it, delete `community/data-access/markdown-renderer.ts` and its spec, and drop `marked` and `dompurify` from `package.json` if nothing else uses them (`marked` is also used by `markdown-format.ts`).
- **Kit.** A toolbar slot in `generic-markdown-editor` `tabs` would let the bar sit between the tabs and the textarea. Open an issue in the UI kit repository if the team wants it.
- **Search and mentions** (backend): HTML tags are indexed as words, and the `@agente` event sends HTML as is; tracked in the backend issue.

## Out of scope

- Editing `features/courses`, `features/challenges` or `.github/`.
- Migrating course or challenge content, and the kit `html` format gaps (styles, images).
- Editing a comment (no such flow in the frontend).
- Surfacing the kit's `fallback` output ("shown as plain text") to the reader.

## Log

- **L1** (2026-11-09): rendering moved to `generic-markup-view`, editors back to `tabs` with an `app-community-markdown` preview, `@deprecated` on the old renderer, WYSIWYG engine test helper deleted. No command was run.
- **L2** (2026-11-10): selectable format. `contentFormat` in models, service, thread and mock server; `app-community-content-editor` with Markdown / HTML selector; formatting toolbar restored for Markdown mode; comments with tabs, toolbar and `generic-markup-view` (`TEXT` vs `MARKDOWN`); i18n es/en/pt; specs. No Angular command was run (memory); only `node --test` on the mock server.
