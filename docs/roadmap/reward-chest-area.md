# Reward chest area and game lifecycle

The reward-game chest has a dedicated seven-hex clearing and a three-hex connection near the
starting market. Ordinary content chests and backend game rules are unchanged.

## Placement and rendering

- The generator first completes the original island, buildings and portals. It flood-fills from
  spawn and searches accessible boundary tiles near the market for a free spur in any of the six
  hex directions. It never deletes existing walkable terrain or overwrites a road group.
- Added coordinates are unique and unoccupied. The clearing, access and a one-hex scenery apron
  are reserved before decoration and NPC placement. Snow scenery and pirate tentacles also
  respect the reserved space.
- Forest and snow use trails; desert uses a terrace; lava, space and cyberpunk use decks;
  zombie and cemetery use paved approaches; Japan and pirate use wooden bridges. Sandstone
  retains its existing meadow alias: eleven catalogue names map to ten engine biomes.
- Decks follow the selected hex direction. Each owns one shared unit-box geometry and two
  materials, disposed once. Initialization clears the previous deck even when the new layout
  has no reward area. A precomputed coordinate Set handles road rendering exclusions.

## Availability and asynchronous work

- Readiness comes from the student's enabled/available server status, independently of proximity.
  Same-course refetches retain the last resolved status while pending or after a network error.
  Course changes clear it immediately; generations reject stale and out-of-order responses.
- Expired availability windows are not advertised. Starting an actual attempt invalidates cached
  readiness while preserving reward metadata, so closing a consumed game cannot restore its aura.
- Every frame reads the current media-query preference. Reduced motion or disabled effects leave
  a static ring; otherwise a soft yellow glow, a gentle pulse and twelve particles indicate readiness.
- Replacing a chest clears references before disposing old resources. Generation checks prevent
  obsolete GLB loads from attaching to a rebuilt or replaced world.

## Preview and the 28-card board

Opening the modal only displays the public fourteen-symbol catalogue twice. It sends no attempt
creation request. Closing preview, including during the initial animation, cannot consume a cooldown.
The existing server attempt is created only after **Begin**; start retries reuse its ID and the
server still owns shuffling, picks, rewards and cooldown enforcement.

The existing GenericModal is retained as explicitly requested. The board sizes rows to the viewport,
uses seven columns on desktop, five on portrait phones and fourteen on wide, short screens.
It keeps all 28 cards visible in preview and play at the tested viewports, with 44px minimum targets.
Existing keyboard interaction, accessible names, close behavior and reduced-motion styles remain.

## Review follow-up

Develop was merged into the PR branch, without rebasing, through commit c8f05328a3d6 as the updated
base. The final diff contains no ranking files. The role/profile logic raised in review was inherited
from develop and is outside this chest change.

The one-off preview/check scripts, generated result JSON and screenshot binaries were removed from
the PR diff. Local diagnostic artifacts are kept outside the repository. No resume file is accepted
as test evidence and no standalone Chrome/port-specific script is needed by the unit suite.

## Verification

Standard colocated tests cover global terrain connectivity (including 250 varied biome/seed worlds),
blocked candidate sides, road uniqueness, stale refreshes, live motion changes, GLB replacement,
shared resource disposal, preview cancellation and single attempt creation on Begin. The existing
world generator, chest animation, modal and page suites remain regression coverage.

Browser layout checks use the real component template, stylesheet and UI kit with a local game
fixture. At 1366x768, 1280x720, 390x844, 375x667 and 844x390, both preview and play show all 28
cards without body scrolling and with minimum 44px targets. This is emulated viewport evidence,
not a claim about physical mobile input or gateway authentication.

Validation uses TypeScript no-emit checks, focused Vitest/Angular tests and npm run verify.
The focused regression runs pass 262 tests (105 generator/state/engine, 140 page and 17 modal).
No local production ng build is run, per repository rules. No backend endpoint, migration,
permission, organization rule or ranking behavior is changed.
