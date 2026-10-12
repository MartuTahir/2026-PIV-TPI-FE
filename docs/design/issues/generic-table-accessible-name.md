# GenericTable: expose an accessible table name

## Component change

Add an `ariaLabel` input or a caption slot to `GenericTable` in `@2026-p4-fe/ui`.

## Use case

The student history page at `/challenges/attempts` uses `GenericTable` to compare attempts across courses. The installed kit names the surrounding region, but does not expose a way to name its internal native table.

## Proposed API

`readonly ariaLabel = input<string>();`, forwarded to the native table as `aria-label`. Alternatively, support a projected caption. Keep existing consumers compatible.

## States

The name remains available in loaded, empty, filtered, and loading contexts. This change does not alter hover, focus, active, or disabled styling.

## Accessibility

Provide a translated accessible table name, column header scopes, and keyboard-operable actions. Consumers must not need DOM mutation or internal stylesheet overrides.

## Existing component limitation

`GenericTable` exposes columns and custom cells, but no caption or table-name input in the installed version. The page uses a labelled surrounding region until the library supports this requirement. This document is an issue draft, not a claim that a GitHub issue has been opened.
