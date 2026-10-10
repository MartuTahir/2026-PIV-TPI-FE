# T-08.4 — Frontend visual validation

## Result

The 37 T-08.3 outputs are technically loadable, but they are **not ready to replace the production
assets**. The real frontend loaded all 115 GLBs in both variants, with no missing GLB, failed GLB
request, or JavaScript exception. Visual review nevertheless found transform or assembly changes in
17 of the 37 quantized candidates when rendered through the production world's Three.js r160 import
map and `GLTFLoader`.

**Technical loading validation passes, but visual equivalence fails for 17 of 37 quantized models.
Production assets must not be replaced until the quantization pipeline is corrected and T-08.4 is
repeated.**

This result does not invalidate the selective savings measured in T-08.3. It shows that the T-08.3
structural and loader checks were insufficient to detect missing quantization compensation
transforms. No production GLB was retained or changed by this task.

## Procedure

The T-08.3 outputs were regenerated with the approved command:

```powershell
node scripts/3d/optimize-glb-corpus.mjs run --confirm-run
```

`stage-quantized-assets.mjs apply` then performed a reversible, hash-checked substitution of the 37
candidate paths inside this worktree. It copied every original to the ignored T-08.4 evidence
directory before replacement, verified the 37 output hashes, and verified that the other 78 originals
were untouched. `restore` put the saved originals back and verified all 115 source hashes.

The Angular development server was run with the repository's normal `ng serve` entry point. The
validation driver opened the production world at
`/assets/roadmap/world-3d/index.html`, exercised Desert, Forest, Sandstone, Snow, Nether, and Space,
and observed network, console, and runtime events through Chrome DevTools Protocol.

For reproducible visual inspection, the driver also rendered the 37 candidates in four deterministic
gallery pages. These galleries execute inside the production world page and import the same Three.js
r160 and `GLTFLoader` exposed by its import map. Each GLB is wrapped in an external normalization
group, so authored and quantization compensation transforms remain intact.

## Frontend loading

| Area / biome | Original                               | Quantized pass                         | Errors               | Visual difference                                                    |
| ------------ | -------------------------------------- | -------------------------------------- | -------------------- | -------------------------------------------------------------------- |
| Desert       | Ready; 22 GLB requests, 0 GLB failures | Ready; 22 GLB requests, 0 GLB failures | No GLB or JS failure | Visible layout/assembly changes in quantized shared and biome assets |
| Forest       | Ready; 22 GLB requests, 0 GLB failures | Ready; 22 GLB requests, 0 GLB failures | No GLB or JS failure | Visible layout/assembly changes in quantized shared and biome assets |
| Sandstone    | Ready; 22 GLB requests, 0 GLB failures | Ready; 22 GLB requests, 0 GLB failures | No GLB or JS failure | Visible layout/assembly changes in quantized shared and biome assets |
| Snow         | Ready; 22 GLB requests, 0 GLB failures | Ready; 22 GLB requests, 0 GLB failures | No GLB or JS failure | Visible layout/assembly changes in quantized shared and biome assets |
| Nether       | Ready; 23 GLB requests, 0 GLB failures | Ready; 23 GLB requests, 0 GLB failures | No GLB or JS failure | Visible layout/assembly changes in quantized shared and biome assets |
| Space        | Ready; 29 GLB requests, 0 GLB failures | Ready; 29 GLB requests, 0 GLB failures | No GLB or JS failure | Visible layout/assembly changes in quantized shared and biome assets |

The six biome passes requested 30 distinct GLB URLs. The separate production-loader corpus sweep
requested and loaded all 115 GLBs: 115/115 for the original pass and 115/115 for the quantized pass.

Both variants produced the same unrelated `favicon.ico` 404. Neither produced a GLB HTTP failure,
network failure, or JavaScript exception. The world emits existing overlap diagnostics through
`console.error` and `console.warn`. Their counts increased from 12 errors and 12 warnings in the
original pass to 24 errors and 36 warnings in the quantized pass because the altered candidate bounds
created additional reported overlaps.

## Visual review

The deterministic galleries classify 20 candidates as visually equivalent and 17 as mismatches.
The mismatch set includes the Desert, Forest, Nether, Sandstone, Snow, podium, shop, and Space house
assets; several planets; `Billboard-dec.glb`, `Temple-dec.glb`, `Ship-veh.glb`, and `snowman.glb`.
Observed failures include missing or displaced subparts, changed orientation, flattened geometry, and
incorrect multi-part assembly. The exact 37-model classification is recorded in
`visual-review.json`.

## Controlled root-cause test

`desert_voxel_low_poly.glb`, `earth-dec.glb`, and `snowman.glb` were rendered original/quantized
side by side in two isolated environments. Both environments used the same camera, lighting, and
external normalization transform:

- the production import map: Three.js and `GLTFLoader` r160;
- the T-08.3 validation version: Three.js and `GLTFLoader` `0.186.0`.

All three quantized models failed identically in both versions. The original models rendered
correctly in both versions. Bounds were identical across loader versions, and local and world node
matrices had a maximum original/quantized delta of zero. The failure is therefore not specific to
r160 and does not originate in the world layout.

| Model                       | Original bounds size                       | Quantized bounds size | Node matrix delta | Isolated result                                                    |
| --------------------------- | ------------------------------------------ | --------------------- | ----------------- | ------------------------------------------------------------------ |
| `desert_voxel_low_poly.glb` | `11, 5.4000001, 10`                        | `2, 1.09094516, 2`    | `0`               | Quantized house and props collapse into normalized space           |
| `earth-dec.glb`             | `377.23841095, 382.80619812, 449.80000687` | `2, 2, 0.38847011`    | `0`               | Quantized planet collapses to an almost invisible flattened object |
| `snowman.glb`               | `1.06842494, 1.20912296, 0.84057221`       | `2, 2, 2`             | `0`               | Quantized parts expand and become incorrectly assembled            |

The T-08.3 config resolves `@gltf-transform/functions` with `createRequire()`. Package exports select
`dist/index.cjs`, while the CLI and its `Document` use the ESM build. The quantization implementation
uses `parent instanceof Node` before applying corrective transforms in `transformMeshParents()`.
Because the CommonJS and ESM builds contain different `Node` class identities, that test fails for
every mesh parent. Positions are rewritten into the normalized quantization volume, but their
compensating node transforms are skipped.

Three diagnostic runs on the Desert house confirmed the cause:

- stock CLI `quantize`: original bounds preserved within quantization tolerance;
- custom command with either `cleanup: false` or `cleanup: true`, using the CommonJS functions build:
  bounds incorrectly normalized to approximately `[-1, 1]`;
- the same custom transform using the ESM `dist/index.js` functions build: original bounds preserved
  within quantization tolerance.

The minimal resolution is to make the T-08.3 config load the same ESM functions/core instance as the
CLI, then regenerate only the 37 temporary candidates and repeat all structural, bounds, isolated
visual, and frontend validations. Bounds preservation must become a blocking validation. No Three.js,
`GLTFLoader`, Angular, or production asset upgrade is required by this diagnosis.

T-08.4 deliberately does not apply that fix or regenerate the candidates. The pipeline correction
must be implemented in a separate corrective task created only after T-08.4 is merged into `develop`.

The global biome pixel metrics are retained only as diagnostic evidence. The world assembles some
decorations asynchronously, so full-scene pixel percentages are not an acceptance threshold. The
fixed per-model galleries are the authoritative visual comparison for the 37 candidates.

## Evidence

The JSON files listed below were later removed from the working tree; they remain in the evidence
archive and in Git history, as described in the evidence [`README.md`](./evidence/README.md). The
captures and the isolated harness are still in the evidence directory.

- `original-results.json` and `optimized-results.json`: six-biome observations and 115-model loader
  sweeps.
- `visual-review.json`: exact visual status for all 37 candidates.
- `comparison-results.json`: compact pixel diagnostics for six biomes and four candidate galleries.
- `isolated-r160-results.json` and `isolated-r186-results.json`: bounds, node and mesh counts, and
  the local/world matrix comparisons for the controlled sample. Their per-node transform records had
  already been removed earlier; each file kept a `nodeRecordDetail` block with the recomputed
  maximum deltas and the hashes, commit and blob needed to check those records against Git history.
  The node list was stored once, in `isolated-r160-results.json`.
- [`README.md`](./evidence/README.md) in the evidence directory lists the JSON files that remain
  and explains how to recover the removed ones from Git.
- `captures/isolated`: directly comparable r160 and 0.186.0 captures.
- `captures/original` and `captures/optimized`: source screenshots.
- `captures/comparisons`: original/optimized side-by-side images.

## Safety result

- Production split during the temporary pass: 37 quantized copies and 78 untouched originals.
- Final `src/assets` state: 115/115 SHA-256 hashes match T-08.3 and no diff from `HEAD`.
- `package.json` and `package-lock.json`: unchanged.
- Angular and production Three.js code: unchanged.
- Generated GLBs and backups: retained only below ignored evidence directories and not eligible for
  version control.
- Recommendation: do not replace the 37 production assets with the current outputs.
