# NPC world: characters instead of chests (moon biome) — and how to bring it to other biomes

The hexagonal world (`/roadmap/play/:courseId/:sectionId`) renders one section as an island: each
challenge node is a **tower** and the content nodes before it are its **chests**. The moon biome
(`space`) is the prototype of a different way to play the same section:

|                                  | Every other biome (today) | Moon (`space`)                                                |
| -------------------------------- | ------------------------- | ------------------------------------------------------------- |
| Content nodes (PDF, video, link) | Chests along the road     | No chests: the challenge's **keeper** hands them in a talk    |
| Theoretical challenge            | Tower                     | The keeper **is** the challenge (no tower drawn)              |
| Practical challenge              | Tower                     | Tower + keeper next to it; a locked tower says who to talk to |
| Annexes already read             | Re-open the chest         | **Librarian** at the **Biblioteca** (every biome)             |
| Node buildings                   | Medieval pack             | Per-biome table (`BIOME_BUILDINGS`): radar tower              |

Nothing changes in the backend: towers and chests keep the node ids, so reading an annex still
calls `POST /nodes/{id}/read` (HU-06), the annex panel still asks the node detail (HU-05) and a
challenge still opens through `ChallengesService.startAttempt` →
`/challenges/theoretical/attempts/:id` or `/challenges/practical/attempts/:id`.

## Behaviour (moon)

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
3. **Locked practical tower:** its panel says "Primero hablá con X" (`towerHint`) with a
   "¿Dónde está? 👀" button; approaching it already makes the keeper wave with a yellow arrow over
   its head (`World3dService.highlightNpc`, 8 s).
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
| Who says what                             | `domain/npc/npc-dialogue.ts`                       | `NPC_CAST`, `castFor`, `LIBRARIAN`, `challengeTalk`, `afterReadingLine`, `departureLine`, `librarianTalk`, `towerHint`                                          |
| Character behaviour                       | `engine/npc-controller.ts`                         | patrol, greet, face the student, reactions; clip aliases (`Hello`, `Idle_A`, `Walking_A`, `Interact`)                                                           |
| 3D                                        | `engine/world-3d.service.ts`                       | `isNpcChallenge` (no theoretical tower), annex scenery, `holderOf`, `goToAttachment`, `startDialogue(moduleId?)`, `highlightNpc`, `buildLibrarian`, `NPC_SCALE` |
| Camera while talking                      | `engine/camera-controller.ts`                      | `startDialogue` / `finishDialogue`                                                                                                                              |
| Page                                      | `pages/hex-world-page/`                            | `talk`, `dialogue`, `handedAnnex`, `shownAnnex`, `backToTalk`, `towerHint`, `showHolder`                                                                        |
| Dialogue box                              | `ui/npc-dialogue/npc-dialogue.component.ts`        | typewriter + options                                                                                                                                            |

The moon's look (starry void shader, craters, dust, stars, planets) is in the same engine file
(`starryVoid`, `proc:crater`, `updateMoonDust`, `startStarfield`, `addPlanets`). Every ambience
effect turns off with **X** (`setEffectsEnabled`) and is released in `destroy()`.

## Bringing it to another biome

Everything below is gated by one flag per layout, `WorldLayout.annexesByNpc`, today
`biome === 'space'`. Steps for, e.g., `meadow`:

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

## Zombie biome (post-apocalypse)

Biome `zombie` (front `Zombie`, editor option "🧟 Zombie"). The backend has no `ZOMBIE` value yet, so
`toBackendBiome` saves it as `MEADOW`. It keeps the standard section layout (no NPCs: chests,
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
smoke, zombies rooted beside the road that move as you pass (frozen in rest pose when off), and a
ruined skyline in the backdrop. No graphic violence (blood is a flat splat).

**Not done:** guardians and annexes handed by characters (as on the moon, HU-51) — optional task
T-56.4.

## Known limitations

- The section's biome is stored by the backend (`section.biome`, tpi-roadmap V22) and chosen in
  the teacher's editor; `?biome=space` still previews a world without editing the section. Every
  section write sends the biome, because the backend's PUT is a full replacement.
- The Motor de Desafíos must be running and the user must be a STUDENT for "Ir al desafío" to open
  a real attempt; otherwise the page shows "No se pudo abrir el intento".
- The Biblioteca stands on grass next to the start road instead of on its own road end (a new road
  branch would move every map): the "buildings on hex_road_M" test excludes it on purpose.
- Chrome pauses `requestAnimationFrame` on hidden tabs: when testing, keep the tab visible.
