# Terms of service: how the screens work

The frontend half of the versionable Terms and Conditions. The decisions, the gate and the API
are in `tpi-users` (`docs/SPEC-terms-of-service.md`, DEC-T01 to DEC-T28); this is what each
screen does with them.

## Who sees what

| Screen                                               | Who                                              | What it does                                                                                                                                                                         |
| ---------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sign-up (registration, cohort and staff invitations) | Everybody                                        | The words "Terms and Conditions" in the sentence next to the checkbox open a drawer with the current version for the chosen role. Its footer accepts (ticks the checkbox) or closes. |
| `/accept-terms` (the gate)                           | Whoever never accepted, or whose deadline passed | One big card that opens the drawer; Accept and "No acepto". Declining asks for a confirmation, leaves a trace with `POST /me/terms/reject` and ends the session.                     |
| Profile, security tab                                | Everybody                                        | "Versiones": the current version first, then the retired ones, each in a drawer. "Historial de aceptaciones": the person's own events. The banner of the upcoming version.           |
| `/platform/legal/terms`                              | Platform administrator (`manageTerms`)           | Drafts, versions and the audit. Organization accounts, their ADMIN included, have no access; the old `/admin/legal/terms` link redirects here.                                       |

## Drawers of the terms

All of them read the same way: the change summary, what changed in the person's own section
(`app-terms-section-change`), then the text. The actions sit in the footer, to the left of **Close**.

- **Current version** (profile): **Accept now** when the person accepted another one (any time, with
  or without a deadline) and **Withdraw my acceptance**. Opening it marks its notice as seen.
- **Upcoming version** (banner): the banner says outright whether it has to be accepted
  ("Accepting it is optional..." / "To keep using the platform, accept it before ..."). **Read** opens
  its drawer; **Accept now** or **Withdraw my acceptance** are in the footer.
- A retired version is only read.

## History of acceptances

Events: `ACCEPTED` (green), `REVOKED` (red) and `CANCELLED` (neutral): an early acceptance voided by
a cancelled launch, so a version accepted again later does not read as accepted twice. The pager
shows only past ten events; until then, a count.

## Admin

- **Scheduling.** A draft has no version code. The _Schedule_ drawer (header button, row menu or
  _Save and schedule_ in the editor) asks for the draft (named by when it was created or last edited),
  the code, the start date and whether explicit acceptance is required. The code is suggested
  (the highest published one with its patch bumped, skipping any code another version holds) and
  must be `vX.Y.Z`, X and Y one digit and Z up to two, higher than everything published and at most
  one major ahead. With explicit acceptance on, the deadline follows the start date until the admin
  picks one. The notification to every user is asked in a modal.
- **Drafts and versions.** Lists of ten with the pager hidden until needed. Drafts: newest touched
  first, the last one saved or left lit up. The drafts collapsible opens only with a single draft; the
  versions one starts closed. Saving a draft needs a change.
- **Reading a published version.** Opens on every role together; the filters and Close are fixed and
  only the text scrolls (back to the top when the role changes).
- **Audit.** Read-only list of what admins did with versions, what the platform did and what people
  did with their acceptance, with filters (movement, version, person, dates). Nothing in the screen or
  the API edits or deletes an entry. It asks for nothing until it is opened.

## Files

`features/admin/slices/18-legal-terms` (page, `ui/terms-audit`, `ui/locale-picker`),
`features/auth/ui/{terms-acceptance,terms-history,my-terms-history,terms-section-change}`,
`features/auth/pages/accept-terms-page`, `core/ui/help-hint/help-hint-beside-title.directive.ts` and
`core/ui/fill-drawer-height`.
