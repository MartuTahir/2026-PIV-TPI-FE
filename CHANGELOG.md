# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project
uses [Conventional Commits](https://www.conventionalcommits.org/).

## [Unreleased]

### Added

- Search and explicitly create credential groups inside the challenge clone drawer selector.

- Profile screen **Mis credenciales de Git** (`/o/:slug/profile/git-credentials`) with a menu entry
  after **Mis keys de IA**, gated by the `viewPersonalGitCredentials` read capability.
- Data access for the personal Git credential API v1: credentials, groups, summary, audit history,
  metadata edits, access reduction, single/selected/group/all revocation and group management.
- One-time expiration selection on the challenge clone drawer: 7/15/30/90/180 days, a custom
  date-only date with the browser IANA time zone, or no expiration. Credential `expires_at` is
  nullable; the bootstrap expiry stays finite.

### Fixed

- The professor gradebook no longer fails with HTTP 414 on a course with many challenges: the matrix and the per-student breakdown send their scope in the body of Motor's read-only POST form instead of one `challenge_ids` query parameter per challenge (and a second one per mandatory challenge), which went past the 4096 bytes the Gateway accepts.
- A staff invitation opened in a browser with the session of another account now warns about it
  and offers to close it, so the last step no longer lands on that other account.
