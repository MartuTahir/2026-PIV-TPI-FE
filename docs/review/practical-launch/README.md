# Practical launch screen evidence

Captured on 2026-10-17 from the actual Angular development server in Opera on
Windows, using the isolated P01 mock profile and the fictitious student account.
Images show real rendered UI, not design mockups. No real pairing code, personal
account, repository, or Desktop session is used. The displayed image digest and
pairing code are fixtures and must not be executed.

The browser was maximized and captured in full-screen mode at 1920 × 1080.

## Captures

- [Dark overview](dark-overview.jpg): prerequisites and the introductory sequence.
- [Dark commands](dark-commands.jpg): terminal instructions and the secondary code action.
- [Expanded requirements](dark-requirements.jpg): icon rows and disclosure spacing.
- [Expanded troubleshooting](dark-troubleshooting.jpg): separated symptoms and remedies.
- [Light troubleshooting](light-troubleshooting.jpg): the same help in the light theme.

## Limits

These captures demonstrate layout and visible controls, not live Docker execution
or backend integration. NVDA, measured contrast, text-spacing overrides and a
complete keyboard-only acceptance pass remain pending. Automated tests cover the
existing launch states, expiry, command validation and focus behavior.

The temporary projected-content spacing is intentionally retained until the
published UI Kit includes the shared disclosure spacing change tracked by UI Kit
PR #135. Recheck it when upgrading the package to avoid double spacing.
