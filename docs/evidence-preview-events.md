# Evidence panel: preview window events

The stacks that serve a web front show the student's application in the preview window of the desktop app, with
the browser developer tools allowed. The desktop reports that window and the backend catalogs the events; this
page says how the panel presents them. The contract (payloads, consent version 3, flags and the rollout order)
is `docs/app_doc/assessment-preview-events-contract.md` in `tpi-practical-challenge`.

## Types and groups

The group of each type is the one the telemetry API returns (`TelemetrySeriesProjection.group`), so the legend
colors and the group filters agree with the server.

| Type                      | Group      | Name (es)                                  |
| ------------------------- | ---------- | ------------------------------------------ |
| `PREVIEW_WINDOW_OPENED`   | workspace  | Se abrió la vista previa de la aplicación  |
| `PREVIEW_WINDOW_CLOSED`   | workspace  | Se cerró la vista previa de la aplicación  |
| `DEVTOOLS_OPENED`         | workspace  | Se abrieron las herramientas del navegador |
| `DEVTOOLS_CLOSED`         | workspace  | Se cerraron las herramientas del navegador |
| `BROWSER_CONSOLE_SUMMARY` | execution  | Resumen de la consola de la vista previa   |
| `APP_QUIT`                | connection | La aplicación se cerró durante el trabajo  |

A blocked attempt of the preview to leave its allowed origin is an `EGRESS_BLOCKED` event (origin `PREVIEW`): it
keeps its existing entry in the `quality` group and its per-host flag.

The entries live in `EVIDENCE_EVENT_CATALOG` (`evidence-catalog.ts`) with their texts under
`evidencePanel.catalog.events.*` in `es.json`, `en.json` and `pt.json`. A type the catalog does not know still
renders with the safe unknown name, and its detail shows only the generic "content not classified" note (the
detail does not list the payload fields of an unclassified type, such as the console counts), so the panel never
breaks and never depends on the order in which the repositories ship.

## What the texts must not say

The help text of each event states what it does not prove. Two points matter for a teacher:

- **Developer tools.** They are allowed. What was done inside them is not recorded, and changing the live page
  from there leaves no other trace, so what the preview shows during an opened-to-closed span is not proof of what
  the code does.
- **Console summary.** It counts errors and warnings and shortens the most frequent errors; it is not the whole
  console and does not show a student fault by itself.

None of the texts accuses: they report facts the application declared, like every other client event.
