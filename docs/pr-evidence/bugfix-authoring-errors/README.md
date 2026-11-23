# Bug-fixing authoring feedback evidence

These screenshots were supplied during manual testing of the local authoring mock. They show
the actual frontend with fixed API responses, not real Java compilation, Sandbox execution,
GitHub commits, or production publication. The UI uses its Spanish locale; captions and review
documentation are in English.

These historical captures predate the required commit-message save prompt. The updated
flow asks for that message before starting validation; the screenshots document feedback
states rather than the complete current save interaction. Current behavior is covered by
the authoring component, service and mock tests.

The mock recipes and scenario limitations are documented in
[practical-authoring-api.md](../../../mock-server/practical-authoring-api.md).

| Scenario                                         | Evidence                                               |
| ------------------------------------------------ | ------------------------------------------------------ |
| Successful save updates the saved validation     | [Valid save](valid-save.png)                           |
| No private test detects the bug                  | [Invalid draft preview](invalid-preview.png)           |
| Compilation failure while testing the draft      | [Preview compilation failure](compilation-preview.png) |
| Compilation failure while saving                 | [Save compilation failure](compilation-save.png)       |
| Test outside the supported folders while testing | [Preview path rejection](misplaced-preview.png)        |
| Test outside the supported folders while saving  | [Save path rejection](misplaced-save.png)              |

The last four captures show a single feedback region for the most recent action. Preview errors
ask the teacher to test the draft again; save errors explain that nothing was saved and ask the
teacher to save again. Rejection of an invalid save, preservation of the draft, and replacement
of preview/save notices in both directions are also covered by automated tests.
