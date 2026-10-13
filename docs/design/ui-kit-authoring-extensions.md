# UI kit extension proposal: IDE authoring controls

Status: issue draft for `2026-P4-FE/2026-PIV-TPI-UI-KIT`.

## Closable GenericTabs

The practical challenge authoring screen needs the open-file strip from Stitch project `3548822644343717541`, screen `031885689f464b0d99acdcb96ff6a4a5`: select a file, identify modified drafts, and close each tab independently.

Proposed API: add optional `closable` and `modified` to `GenericTabItem`; accept a translated `closeLabel` formatter; emit `tabClose` without emitting `tabChange`. Preserve `activeId`, existing sizes, token styling and keyboard semantics. Support active/inactive, hover, focus, disabled, dirty and empty states. The close control needs an accessible name including the file path. After closing a focused tab, focus the adjacent tab or a provided fallback.

Existing `GenericTabs` has no close action or content projection for each tab. Until the extension is available, `AuthoringOpenFilesComponent` composes institutional `GenericButtonStyle` and `GenericIconButton` controls as a named navigation strip. It deliberately uses native button navigation rather than claiming incomplete ARIA tab semantics.

## Context-positioned GenericDropdown

The same screen needs the creation menu at a pointer location or from Shift+F10. Proposed inputs: optional anchor point and controlled visibility; outputs for dismissal and selection. Preserve the current items API and button variants. Support keyboard arrows, Home/End, Enter, Escape, focus restoration and viewport collision handling. Cover default, focus, disabled, empty and narrow-screen states.

The current dropdown renders its trigger and has no point anchor or focus/keyboard handling. `AuthoringContextMenuComponent` positions the existing `GenericDropdown` and supplies focus and keyboard behavior externally, without changing library internals. It retains the built-in trigger until the kit supplies a context-menu variant. The normal explorer toolbar always exposes the same actions for keyboard and touch users.
