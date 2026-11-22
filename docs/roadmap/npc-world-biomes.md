# NPC world: historical moon prototype and current character behavior

> **Status (2026-10-24):** the moon/keeper flow below is a historical prototype, not the current
> roadmap behavior. The current world keeps challenge towers and content chests in every biome.
> NPCs are currently used for the course guide and the librarian; challenge access is controlled by
> explicit prerequisites and the backend Gate. For active prerequisite, mandatory-reading, and fog
> rules, see
> [Roadmap prerequisite and completion policy](./prerequisite-gate-policy.md).

The hexagonal world (`/roadmap/play/:courseId/:sectionId`) renders one section as an island. In the
current implementation, every biome uses challenge **towers** and content **chests**. The moon
(`space`) was the prototype of a different presentation; the table records that design for context,
not as a description of the current flow:

|                                  | Current behavior                           | Historical moon prototype                         |
| -------------------------------- | ------------------------------------------ | ------------------------------------------------- |
| Content nodes (PDF, video, link) | Chests along the road                      | Keeper hands them in a talk; no chests            |
| Theoretical challenge            | Tower                                      | Keeper represents the challenge; no tower         |
| Practical challenge              | Tower                                      | Tower plus keeper; prototype included a talk hint |
| Annexes already read             | Re-open the chest                          | Librarian at the Biblioteca                       |
| Node buildings                   | Per-biome buildings; default medieval pack | Per-biome table (`BIOME_BUILDINGS`): radar tower  |

Nothing changes in the backend: towers and chests keep the node ids, so reading an annex still
calls `POST /nodes/{id}/read` (HU-06), the annex panel still asks the node detail (HU-05) and a
challenge still opens through `ChallengesService.startAttempt` →
`/challenges/theoretical/attempts/:id` or `/challenges/practical/attempts/:id`.

## Final landmark size

All ten playable biomes use `final-castle-fit.ts` after their model-specific fitting.
The final building targets **7 world units high**, with **6 units maximum width or
depth** measured in its own axes. Scaling is uniform; the width cap takes precedence
for broad silhouettes. The necropolis finishes at 7 units high, while the pirate
ship finishes near 6.5 because it reaches the width cap. Their base remains seated
on the local terrain and their entrance keeps its heading. The collider is measured
after this final adjustment. This policy only affects the section's final building;
challenge towers, annexes and scenery retain their existing sizes.

Approach selection also rejects points whose hex center lies inside a building:
route planning traverses those centers, so a free edge alone cannot be a valid
destination beside an enlarged castle. This check uses the existing collision
bounds and does not run path searches during minimap updates.

## Historical moon behavior (prototype)

The following describes the prototype interaction. It is not active behavior to rely on when
changing the current roadmap:

1. **Keepers.** One per challenge of the section, from `NPC_CAST` in order (alien, astronaut, mech,
   tinted variants...). It shows up with its fog stretch. Press **E** near it to talk.
2. **Talk** (`challengeTalk`): who it is and which challenge it guards → what is left of the unit
   (annexes read, challenges passed) → its challenge:
   - unread annexes of **this** challenge: one option each. Picking one opens the same panel a chest
     had (HU-05 node detail + "Leer", "← Volver con X"). After reading, the student is back in the
     talk: "¡Listo! Guardé «A» en la Biblioteca..." plus what comes next (`afterReadingLine`);
   - all read, theoretical: "Ir al desafío 🚀" → a last line (`departureLine`) and, 1.8 s later,
     `openChallenge` (same flow as a tower);
   - all read, practical: "the tower is open, go solve it";
   - passed: retry (theoretical) or congratulations (practical).
3. **Locked practical tower:** the prototype panel said "Primero hablá con X" and offered a
   location action that highlighted the keeper. The current roadmap does not show this tower hint
   or route prerequisite access through a keeper. `highlightNpc` remains a 3D engine capability,
   but it is not the current prerequisite UI.
4. **"Nodos de la unidad" panel:** a content node takes the student to the character holding it.
5. **Librarian** (every biome): Archibaldo 🧙, a mage built like the student's avatar
   (`AvatarModularService`, KayKit pieces and rig clips) at the Biblioteca (church + 📚) next to
   the start road. Lists every annex read to open it again; on the moon it also hands the annexes
   of a section with no challenges. Off the moon a chest read for the first time shows
   "📚 Archibaldo lo guardó en la Biblioteca".

## Where it lives

All under `src/app/features/roadmap/`:

| Concern                                   | File                                               | Key symbols                                                                                                                                                     |
| ----------------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Challenge kind on towers                  | `domain/world-gen/from-nodes.ts`, `world-types.ts` | `Module.challenge` (`'theoretical' \| 'practical'`; boss = practical)                                                                                           |
| Layout: characters, Biblioteca, buildings | `domain/world-gen/world-gen.ts`                    | `NpcSpot` (`role: 'keeper' \| 'librarian'`), `LIBRARY_ID`, `annexesByNpc`, `BIOME_BUILDINGS`, `spaceNpcModel`, `ADVENTURER_NPC_MODEL`                           |
| Who says what                             | `domain/npc/npc-dialogue.ts`                       | `NPC_CAST`, `castFor`, `LIBRARIAN`, `challengeTalk`, `afterReadingLine`, `departureLine`, `librarianTalk`                                                       |
| Character behaviour                       | `engine/npc-controller.ts`                         | patrol, greet, face the student, reactions; clip aliases (`Hello`, `Idle_A`, `Walking_A`, `Interact`)                                                           |
| 3D                                        | `engine/world-3d.service.ts`                       | `isNpcChallenge` (no theoretical tower), annex scenery, `holderOf`, `goToAttachment`, `startDialogue(moduleId?)`, `highlightNpc`, `buildLibrarian`, `NPC_SCALE` |
| Camera while talking                      | `engine/camera-controller.ts`                      | `startDialogue` / `finishDialogue`                                                                                                                              |
| Page                                      | `pages/hex-world-page/`                            | `talk`, `dialogue`, `handedAnnex`, `shownAnnex`, `backToTalk`; no `towerHint` or `showHolder` state                                                             |
| Dialogue box                              | `ui/npc-dialogue/npc-dialogue.component.ts`        | typewriter + options                                                                                                                                            |

The moon's look (starry void shader, craters, dust, stars, planets) is in the same engine file
(`starryVoid`, `proc:crater`, `updateMoonDust`, `startStarfield`, `addPlanets`). Every ambience
effect turns off with **X** (`setEffectsEnabled`) and is released in `destroy()`.

## Historical notes for extending the prototype

The following notes describe how the original keeper-and-annex presentation could be extended.
They are not a checklist for the current roadmap implementation. In the current generator,
`annexesByNpc` is `false` and challenge keepers are not generated:

1. **Turn the flag on for the biome** in `genSectionWorld` (`annexesByNpc: space` and the keeper
   loop `modules.filter(m => space && m.challenge)`). Prefer replacing both with a per-biome table
   next to `BIOME_BUILDINGS` (e.g. `NPC_WORLD_BIOMES`) rather than adding `||` conditions.
2. **Pick the characters.** A character needs a looping idle and walk clip and, ideally, a greeting
   and yes/no; `NpcController` maps the common names (see the aliases). Two options:
   - **No new assets (recommended for the medieval biomes):** KayKit adventurers like the
     librarian — `buildLibrarian` shows how to assemble one with `AvatarModularService` and the rig
     clips the student's avatar already downloads. Give each keeper a different class/look.
   - **A model kit:** add a cast per biome (today `NPC_CAST` + `spaceNpcModel` assume the space
     kit folder) and its scale in `NPC_SCALE`.
3. **Annex scenery:** with `annexesByNpc` the chest buildings become non-interactive scenery; give
   the biome its own models in `BIOME_BUILDINGS[biome].annexes` (or keep the medieval houses).
4. **Theoretical towers disappear** automatically for any biome with the flag (`isNpcChallenge`).
5. **Texts:** the talk says "anexos"; the librarian picks its wording from
   `LibrarianContext.fromChests`. Nothing else is moon-specific.
6. **Tests:** `world-gen.spec.ts` asserts today that keepers and `annexesByNpc` exist only on the
   moon ("the Biblioteca in every biome..." and "space NPCs..." cases): update them with the biome.

### Node buildings per biome

`BIOME_BUILDINGS` in `world-gen.ts`: a biome may define its challenge **tower** (a model plus
`parts` drawn with the same transform, e.g. stilts and a roof radar) and its **annex** buildings
(used in turn). A biome without an entry, or without one of the two, keeps the medieval pack in the
section's colour. The medieval deck is still dealt in every biome, so the seeded layout does not
move: only the models change. Models from another kit need a scale in the engine (`SPACE_SCALE`).

## Assets and weight

Rules for new models: lowercase `.glb` under `src/assets/roadmap/world/Hexagon/Assets/gltf/`
(an uppercase or wrong path fails silently and leaves an empty tile), a `LICENSE.txt` next to them,
and measure them first (`glb-bounds.mjs` prints width/height/base) to set their scale.

Moon assets: `decoration/space/` (Quaternius _Ultimate Space Kit_, CC0) — **4.1 MB** in the repo,
5 character files shared by the 10 cast members (tints and sizes tell them apart). The browser
only downloads the models a section uses. Measured on the same section (4 challenges):

|        | Downloaded | Of which world models                                                    |
| ------ | ---------- | ------------------------------------------------------------------------ |
| Meadow | ~6.0 MB    | medieval pack (trees, houses...)                                         |
| Moon   | ~5.7 MB    | ~2.2 MB space kit (3 characters ≈ 1.5 MB) instead of most medieval decor |

The librarian adds `Mage.glb` (~0.35 MB) + its book to every biome, unless the student's own avatar
is a mage (then it is cached).

### Cyberpunk (HU-55)

Assets: `decoration/cyberpunk/` (Quaternius _Cyberpunk Game Kit_, CC0, plus the _Cyberpunk Bar_ by
Nick Slough, **CC BY 3.0**: credited and its changes listed in the folder's `LICENSE.txt`) — 20
models, **2.4 MB** in the repo. Which model plays which role, and the scale/lift that fits each one on a tile, live in
`domain/world-gen/cyberpunk-kit.ts` (`CYBER`, `cyberFitOf`).

- **Buildings** (`BIOME_BUILDINGS.cyberpunk`): the challenge tower is a floating platform (two
  shapes, picked by the section colour through `tower.byColor`); annexes are kit machinery (AC
  units, terminals, a tank, a turret). Castle, flag and Biblioteca use kit pieces too, and the market is the Cyberpunk Bar
  (`bar.glb`: merged by material, no UVs/normals so three.js shades it flat, 1.9 MB → 0.18 MB).
- **Terrain and decor:** neon-tinted hex floor and water, floating decks instead of the mountain
  ring, turrets/streetlights/antennas as decor, and robots guarding each challenge tower (two on
  the ground, one hovering, one on its deck). Same seeded layout as meadow: only models change.
- **Ambience** (`engine/cyberpunk-neon.ts`, `engine/cyberpunk-skyline.ts`): neon outlines on the
  walkable hexes with a pulsing halo (~0.4 Hz, under the 3 flashes/s limit), a skyline of lit
  skyscrapers and a drifting cloud sea. **X** hides the halo and the clouds; the halo pulse and the
  cloud drift also stop with reduced motion. Outlines and skyline are scenery and stay.
- **No characters:** keepers and annexes by NPC stay moon-only (T-55.4 is optional); annexes are
  chests as in the medieval biomes.

Weight: a section loads the 20 kit models (**2.4 MB**) instead of the medieval buildings and trees.
Measured from the file sizes of what a unit loads (tiles, roads and models, not yet in the Network
tab): **2.88 MB against 2.70 MB for meadow, +6.7 %**, within the 10 % limit. The Cyberpunk Bar would
weigh 1.9 MB unoptimised (+71 %), so keep it optimised if it is ever re-exported.

### Feudal Japan

Assets: `decoration/japan/` (Japanese architectural and village kit, CC0 / CC BY with details in
`LICENSE.txt`). Centralized kit transforms, scaling, origin offsets, and asset identifiers reside in
`domain/world-gen/japan-kit.ts` (`JAPAN_KIT`, `japanFitOf`, `isJapanProp`), mirroring `cyberpunk-kit.ts`.
Includes Torii gates, Pagoda, Train Station, Red Plum trees, stone lanterns, wooden fence, barrels, market stalls,
and Maestro Panda.

- **Buildings** (`BIOME_BUILDINGS.japan`): challenge towers are Pagodas (`pagoda.glb`), the unit
  end landmark is a larger Pagoda governed by the shared final-castle size policy, and annexes use Japanese
  houses and market stalls (`House_4x5.gltf`, `MarketStall_Table_Flat.gltf`, `MarketStall_Table_Tiered.gltf`).
  Torii gates are placed along paths leading to challenge doors and endpoints.
- **Terrain and Ambience:** FX ON uses a blue sky (`JAPAN_ATMOSPHERE.sky`: `#b9dce6`),
  procedural Fuji, coastal villages and gardens. The distant skyline no longer loads `city_distant.glb`.
  Explicit market entry activates the cached `apartment.glb` backdrop; closing the shop restores
  the coast. Walking near a market only offers entry. Procedural resources have idempotent disposal;
  apartment loading retains concurrency and failure guards. See [Japan environment](japan-environment.md).
- **Characters:** Maestro Panda (`panda.glb`) serves as the village librarian at the starting spawn,
  providing custom dialogue and Japanese greeting context while handing and tracking unit annexes.
- **Asset Optimization:** The Maestro Panda character originally weighed 3.74 MB with 29 animation tracks.
  It underwent a two-stage optimization pipeline:
  1. Pruning 24 unused animation tracks, preserving only the essential locomotion and interaction clips:
     `Idle`, `Walk`, `Wave`, `Yes`, and `No`.
  2. Deduplication, resampling, and mesh quantization via `@gltf-transform`, outputting a clean standard glTF 2.0
     binary weighing **348.76 KB** (~91% size reduction) without requiring Draco/Meshopt decoders in Three.js.
- **Accessibility (A11y) Review Evidence:**
  - **Color Contrast:** The earlier Lighthouse/color-ratio audit used the previous pink sky
    (`#ffeef2`); it is historical evidence and does not validate the current blue FX sky.
    Current visual and browser-check evidence is recorded in [Japan validation](japan-environment/validation.md).
  - **Non-Color Distinction:** Landmarks and challenge objectives use distinguishable structural silhouettes
    (multi-tiered pagoda roof, distinct torii gate, stone lanterns) so recognition never relies on color perception alone.
  - **Motion Sensitivity (`prefers-reduced-motion`):** Ambient animations (camera drifts, prop bobbing, particle motion)
    automatically deactivate when reduced motion is detected via `reducedMotion` in `world-3d.service.ts`.
  - **Effects Toggle:** Users can instantly toggle off ambient distant skylines and heavy visual effects using the **X** key.
  - **Screen Reader & Keyboard Navigation:** The biome selector in `entity-editor-dialog` includes explicit Spanish
    and English labels (`BIOME_LABEL` unit-tested in `labels.spec.ts`) with appropriate `aria-label` bindings and full
    keyboard focusability.

### Zombie biome (post-apocalypse)

Biome `zombie` (front `Zombie`, editor option "🧟 Zombie"). The backend stores it as `ZOMBIE`
(`Biome` enum, `section.biome`). It keeps the standard section layout (no NPCs: chests,
challenge towers and annexes as in the other non-moon biomes); only models and ambience change.

**Assets** — `decoration/zombie/` (with its `LICENSE.txt`), **3.2 MB** in the repo; the browser only
downloads what a section uses:

| Folder        | Source                                                                                          | Weight  |
| ------------- | ----------------------------------------------------------------------------------------------- | ------- |
| `characters/` | Quaternius _Post Apocalypse Pack_ (3 zombies; some are CC-BY, credit kept in the `LICENSE.txt`) | 1.85 MB |
| `props/`      | Quaternius _Post Apocalypse Pack_ (containers, barriers, street pieces, water tower), CC0       | 0.83 MB |
| `city/`       | Kenney _City Kit (Commercial)_ (ruined skyline), CC0                                            | 0.48 MB |

Paths and per-model fit live in `domain/world-gen/zombie-assets.ts` (`ZOMBIE_FIT` normalizes the
size of each model to a hex).

**Buildings** — no entry in `BIOME_BUILDINGS`: the challenge tower is the procedural
`proc:container_stack` and the annexes are `container-green`/`container-red`. The water tower stands
where the castle is. The positions are the same as with the medieval pack.

**Effects** (all off with the effects toggle): animated campfires (`proc:fogata`) with sparks and
smoke, zombies rooted beside the road that move as you pass, and up to four walkers that pace
the street and stop to reach for you when you come close (all frozen in rest pose when off). The
backdrop is a ruined skyline in three overlapping rings (near, middle, far) centered on the island
and hazed by the fog, so it reads as depth. No graphic violence (blood is a flat splat).

**Not done:** guardians and annexes handed by characters (as on the moon, HU-51) — optional task
T-56.4.

### Cemetery (HU-52)

Biome `cemetery` (front `Cemetery`, editor option "🪦 Cementerio"). The backend stores it as
`CEMETERY` (`Biome` enum, `section.biome`). It keeps the standard section layout (no keepers:
chests, challenge towers and annexes as in the other non-moon biomes); only models and ambience
change, so the seeded layout is the same as meadow's.

**Assets** — `decoration/cemetery/` (Kenney _Graveyard Kit_ 5.0, **CC0**, with its `LICENSE.txt`):
30 models sharing one texture (`textures/colormap.png`), **0.72 MB** in the repo. Files are
renamed to lowercase snake_case and only the texture URI inside each `.glb` is lowercased; the
geometry is unchanged. The kit is close to the hexagon pack's size, so the engine only fine-tunes
each model (`CEMETERY_SCALE`, `CEMETERY_LIFT` in `world-3d.service.ts`; a model without an entry
takes `CEMETERY_DEFAULT_SCALE`).

**Buildings** (`BIOME_BUILDINGS.cemetery`): the challenge tower is a walled crypt
(`crypt_small`) with its roof (`crypt_small_roof`) as a part. The kit's roof does not snap onto
the walls by origin as the moon pieces do, so the engine seats it on top of the walls, measured
from the model (`addParts`, `CEMETERY_ROOFS`). Annexes rotate between two tombs (`crypt_a`,
`crypt_b`) and a stone altar (`altar_stone`); none of them is scattered as decor, so a chest is
told apart from scenery. The final castle uses the project-supplied
`necropolis_cementerio.glb` (see `decoration/cemetery/PROVIDED_BUILDINGS.md`),
initially fitted to a 4.48-unit footprint by `cemetery-buildings.ts`, then normalized
by the shared final-landmark policy above. It retains its
spectral green emission and violet stained glass, uses the shared static-building
cache and has a measured solid collider. The portal faces the existing approach
path. Market, flag and Biblioteca keep their existing models.

**Terrain and decor** (`world-gen.ts`): gravestones, crosses, autumn pines and rocks on free
tiles; crypt, obelisk, fence, lamps and pumpkins on the peninsulas; a coffin and urns next to the
market; bare mountains on the outer ring. A monument (`CEMETERY_LANDMARKS`) and a lit prop
(`CEMETERY_LIGHTS`) are always placed, so the biome reads as a graveyard at a glance. Palette in
`BIOME_STYLE.cemetery`: night sky, withered grass, dark earth path and murky water.

**Ambience** (all in `world-3d.service.ts`):

| Effect             | What it is                                                     | With **X** off       |
| ------------------ | -------------------------------------------------------------- | -------------------- |
| Ground mist        | 16 sprites drifting low over random tiles                      | Hidden               |
| Will-o'-the-wisps  | 36 pale green points in a single draw call                     | Hidden               |
| Lamp lights        | A point light and a glow on the first 3 lampposts and lanterns | Intensity 0, no glow |
| Night sky, palette | Scenery, not an effect                                         | Stays                |

The lights are turned off by intensity instead of visibility: hiding a light changes the light
count and recompiles shaders. With reduced motion the mist, wisps and lamps stay but stop moving
and flickering. The biome carries no information about progress.

**Worlds hub:** the section's island has its own palette, a stone crypt on the peak tile and
gravestones on the nature tile (`archipelago-3d.service.ts`); the card and the HUD show 🪦.

Weight: measured from the file sizes of the models a unit's layout places (4 challenges, 8
annexes; tiles, roads and the avatar are the same in every biome and are not counted, and it was
not read from the Network tab): **1.29 MB against 2.04 MB for meadow, −37 %**, within the 10 %
limit.

**Not done:** keepers and annexes handed by characters (as on the moon, HU-51) — optional task
T-52.4. The kit ships five rigged characters (ghost, keeper, skeleton, vampire, zombie) with
`idle`, `walk` and `emote-yes`/`emote-no` clips, 0.11–0.25 MB each, that are not imported.

### Pirate island (T-53)

Biome `pirate` (editor `pirate`, lowercase and backend-driven: the teacher's
editor does not offer it, it only travels back from saved sections). The
backend stores it as `PIRATE_ISLAND` (`Biome` enum, `section.biome`), mapped in
both directions in `roadmap-mapper.ts` (`TO_BACKEND_BIOME` /
`FROM_BACKEND_BIOME`) and `worldBiomeOf` in `from-nodes.ts`. It keeps the
standard section layout (no keepers: chests, challenge towers and annexes as in
the other non-moon biomes); only models and ambience change, so the seeded
layout is the same as meadow's. `?biome=pirate` previews it without editing
the section.

**Assets** — `decoration/pirate/` (Quaternius _Pirate Kit_, **CC0**, with its
`LICENSE.txt`): the original 71 models, **13.07 MB** in the repo; a section only downloads
the 19 placed models (**3.08 MB**). Palms and rocks on free tiles and the
peninsulas; barrels, chests, cannons, skulls, gold and gems as decor and next
to the market; bare mountains on the outer ring. The kit's `bird` is a flying
pose, so it is excluded from `PIRATE_PROPS` — grounded it reads as crashed;
the procedural sky flock already covers birds. Scales in `PIRATE_SCALE`
(`world-3d.service.ts`): the dock (0.53, one hex face wide) and the ships
(0.55 / 0.61); the dock also sinks 0.14 (`PIRATE_SINK`) so the piles meet the
shore.

**Buildings** — `BIOME_BUILDINGS.pirate` uses three project-supplied GLBs from
`Piratas`, documented separately in `decoration/pirate/PROVIDED_BUILDINGS.md`:
`torre_pirata_tierra.glb` for challenges, `oficina_costera_tierra.glb` for annexes
and readings, and `edificio_barco_jefe.glb` for the final castle. Their combined
download is approximately **4.25 MB**, once per world cache. Static batching
reduces their 682–900 source meshes to 5–7 per building, preserving geometry and
materials. `pirate-buildings.ts` initially fits them to 1.92 / 2.28 / 5.76 world-unit
footprints (annex / tower / castle); the castle then uses the shared final-landmark
policy above. The fitter faces their doors toward the approach paths
and seats their bases on each hex level. The existing measured colliders keep
them solid, and content icons sit above their roofs. Node placement and ocean
animations retain their existing behavior.

The dock is placed by
`world-gen.ts`, not by the table: on the sand/water boundary next to the
market, pushed 0.8 toward the water and rotated to face it
(`faceDoor(...) - π/2`). Red X marks (`red_x.glb`) are pinned to the hex
center (`ox/oz = 0`) while every other decor keeps its jitter, with the same
`rand()` consumption so the layout does not move.

**Characters** — no keepers (T-53.4 is optional): Archibaldo wears the kit's
`pirate_captain.glb` on pirate (`world-3d.service.ts`, librarian spot at the
Biblioteca); everything else about him is unchanged.

**Ambience** (all in `world-3d.service.ts`, ocean in `engine/ocean-3d.ts`):

| Effect           | What it is                                                            | With **X** off |
| ---------------- | --------------------------------------------------------------------- | -------------- |
| Open ocean       | Low-poly animated sea (`OCEAN_Y = -0.2`) replacing the store table    | Hidden         |
| Wandering ships  | 2 ships sailing bow-first on a ring clear of the map                  | Hidden         |
| Footprints       | Pool of 24 fading decals on the sand (`polygonOffset`, no z-fighting) | Hidden         |
| Kraken tentacles | Rigid swaying arms in the coastal water (the kit has no clips)        | Hidden         |
| Stern foam       | Expanding rings trailing the lead ship                                | Hidden         |
| Island palette   | Scenery (`BIOME_STYLE.pirate`: bright sky, beach sand, turquoise sea) | Stays          |

With reduced motion the ships stop wandering and the ocean surface stops
animating; everything still hides with **X**. The biome carries no information
about progress.

**Worlds hub:** the section's island uses the pirate shore colors
(`archipelago-3d.service.ts`: sand, rock, palm green) with a sandy mound and
palm landmark; the card and the HUD show 🏝️ "Isla pirata".

Weight: the 19 placed models weigh **3.08 MB** (the ship at 0.88 MB and the
captain at 0.64 MB are the heaviest); measured from file sizes, not the
Network tab, and tiles/roads/avatar are the same in every biome and are not
counted.

**Not done:** a `BIOME_BUILDINGS` entry (T-53.3), keepers and annexes handed by
characters (as on the moon, HU-51) — optional task T-53.4 — and an editor
option (the biome is backend-driven only). The kit's houses, sharks, skeletons
and named characters (`anne`, `henry`, `mako`...) are in the folder but not
placed.

## Known limitations

- The section's biome is stored by the backend (`section.biome`, tpi-roadmap V22) and chosen in
  the teacher's editor; `?biome=space` still previews a world without editing the section. Every
  section write sends the biome, because the backend's PUT is a full replacement.
- The Motor de Desafíos must be running and the user must be a STUDENT for "Ir al desafío" to open
  a real attempt; otherwise the page shows "No se pudo abrir el intento".
- The Biblioteca stands on grass next to the start road instead of on its own road end (a new road
  branch would move every map): the "buildings on hex_road_M" test excludes it on purpose.
- Chrome pauses `requestAnimationFrame` on hidden tabs: when testing, keep the tab visible.
