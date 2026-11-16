# Avatar Editor — Deduplication of 3D Footwear Options & Hand Accessory Alignment

## Expected Outcome

1. **Unique 3D footwear catalog (`SHOES_OPTIONS`):** The avatar editor in both the 3D Harbor HUD (`app-harbor-avatar-hud`) and the roadmap character panel lists only the **6 distinct 3D footwear models** (`Knight`, `Barbarian`, `Mage`, `Skeleton_Warrior`, `Skeleton_Mage`, `Mannequin`), removing redundant entries whose 3D geometry (`cutoffY < 0.15`), UV maps, and tinted appearance are identical.
2. **Active selection consistency across all archetypes (`canonicalShoesStyle`):** Selecting an archetype whose class shares its footwear mesh with one of the 6 canonical models (`Ranger`, `Rogue`, `Rogue_Hooded`, or legacy `sneakers` → `Mage`; `Skeleton_Rogue` → `Skeleton_Warrior`; `Skeleton_Minion` → `Skeleton_Mage`) highlights the corresponding canonical footwear card in the HUD carousel without breaking backwards compatibility with stored configurations.
3. **Consistent hand accessory & weapon orientation across all 15 character rigs:** Every held weapon (swords, daggers, axes, staffs, wands, bows, crossbows) and handheld item (mugs, mate, rubber duck, energy can, pokeball) points forward (`world +Z`) with its cutting edge or lower grip downward (`world -Y`) in both right and left hands across all character classes, including `Mannequin`.

## Problem & Root Cause

- **Duplicate 3D meshes in KayKit character GLBs:** `SHOES_OPTIONS` previously generated 11 entries (all 10 character classes plus `sneakers`). Inspecting the `LegLeft`/`LegRight` meshes below `cutoffY = 0.15` across all `.glb` files revealed that only 6 distinct footwear meshes exist:
  - `Mage`, `Ranger`, `Rogue`, `Rogue_Hooded`, and `sneakers` (which explicitly loads `Rogue.glb`) share the exact same 536-triangle boot mesh and UV layout (`c2b641bc`).
  - `Skeleton_Warrior` and `Skeleton_Rogue` share the exact same 190-triangle boot mesh (`42e12753`), UV layout (`f7fd17c3`), and `skeleton` texture.
  - `Skeleton_Mage` and `Skeleton_Minion` share the exact same 286-triangle bare skeletal foot mesh (`668f6f98`), UV layout (`bb8592cb`), and `skeleton` texture.
  - Only `Knight` (264 triangles), `Barbarian` (462 triangles), and `Mannequin` (856 triangles) have unique class-specific footwear meshes.
- **Missing `handslot` nodes in `Mannequin.glb` & per-hand/per-weapon axis mismatches:**
  - Unlike the other 14 character rigs, `Mannequin.glb` lacks the `handslot.r` (`handslotr`) and `handslot.l` (`handslotl`) child nodes under `hand.r` and `hand.l`. Falling back directly to `hand.r` / `hand.l` omitted the standard $\pm 90^\circ$ Z rotation, leaving `+Y` pointing straight into the ground (`world -Y`) so swords and weapons pointed vertically into the floor.
  - Across all 15 character rigs, `handslotr` has local `+X` pointing downward (`world -Y`) while `handslotl` has local `+X` pointing upward (`world +Y`). In addition, `axe_1handed.gltf` has its cutting edge modeled on `-X` (pointing upward in the right hand), `crossbow_1handed.gltf` / `Skeleton_Crossbow.gltf` and `bow_withString.gltf` have their primary axes along `Z` instead of `Y`, and upright handheld props (`mug_full.gltf`, `mate_argentino`, `rubber_duck`, `energy_can`, `pokeball`) have their top along `+Y` (tilted $90^\circ$ horizontally without rotation).

## Implementation

- **`src/app/features/harbor/data-access/avatar-options.ts`**:
  - Defined `UNIQUE_SHOE_CLASSES` with the 6 distinct 3D footwear models (`Knight`, `Barbarian`, `Mage`, `Skeleton_Warrior`, `Skeleton_Mage`, `Mannequin`) and derived `SHOES_OPTIONS` from it.
  - Exported `canonicalShoesStyle(style)` using `SHOES_MODEL_ALIASES` to resolve shared class or legacy shoe identifiers (`Ranger`, `Rogue`, `Rogue_Hooded`, `sneakers` → `Mage`; `Skeleton_Rogue` → `Skeleton_Warrior`; `Skeleton_Minion` → `Skeleton_Mage`) to their canonical option in `SHOES_OPTIONS`.
- **`src/app/features/harbor/ui/harbor-avatar-hud/harbor-avatar-hud.component.ts`**:
  - Updated `selectedOption` computed signal to normalize `shoesStyle` via `canonicalShoesStyle`, ensuring the active footwear card is always highlighted in the carousel after switching archetypes or loading a saved configuration.
- **`src/app/features/roadmap/data-access/avatar/avatar-options.ts`**:
  - Filtered `SHOES_OPTIONS` to the same 6 unique footwear classes (`UNIQUE_SHOE_CLASSES`).
- **`src/app/features/harbor/data-access/avatar-modular.service.ts`**:
  - Updated `findHandSlot(model, side)` to synthesize a `handslotr` / `handslotl` child group (`position: [0, 0.096125, -0.0575]`, `rotation.z: ±Math.PI / 2`) whenever a rig only exposes the raw `handr` / `handl` bone (`Mannequin.glb`).
  - Added `orientHandItem(item, fileName, side)` and invoked it in `attachItems` so blades, axes, staffs, wands, bows, crossbows, mugs, and upright items point forward (`world +Z`) with their cutting edge or base downward (`world -Y`) in both hands.

## Reproducible Validation

```powershell
npx ng test --watch=false --include="src/app/features/harbor/ui/harbor-avatar-hud/harbor-avatar-hud.component.spec.ts" --include="src/app/features/harbor/data-access/avatar-config.spec.ts" --include="src/app/features/harbor/data-access/avatar-modular.service.spec.ts"
npm run verify
```
