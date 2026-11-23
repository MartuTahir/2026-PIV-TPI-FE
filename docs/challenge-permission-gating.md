# Existing challenge baseline permissions

Bug-fixing and refactoring baseline reads and runs use distinct capabilities mapped
to the existing Practical permission catalogue. The legacy fallback remains PROFESSOR,
using the existing shared capability snapshot behavior.

The editor disables preview and retry commands when their required capabilities
are missing, and the command handlers apply the same checks. Baseline and preview
resources do not request evidence when the corresponding read capability is denied.
The backend remains responsible for authorization, ownership and organization scope.

No new catalogue permission, screen, rollout flag or grading behavior is introduced.
The frontend has no per-service AUTHZ_MODE contract: standard packs must retain
their catalogue permissions consistently with the backend legacy role policy.
