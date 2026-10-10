# T-08.2 — `KHR_mesh_quantization` pilot

## Identification

| Field         | Value                                                                      |
| ------------- | -------------------------------------------------------------------------- |
| Story / task  | HT-08 / T-08.2                                                             |
| Local date    | 2026-10-02                                                                 |
| Branch        | `feature/t-08-2-quantization-pilot`                                        |
| Base          | `origin/develop`                                                           |
| Base commit   | `eedf3a04269d9b3a9a4b5c854601a1cf53d8faeb`                                 |
| Baseline      | T-08.1 approved and merged through PR #175                                 |
| OS            | Windows 11 Pro 10.0.26200                                                  |
| CPU           | Intel Core i5-10300H @ 2.50 GHz                                            |
| RAM           | 15,84 GiB                                                                  |
| Node          | 22.20.0                                                                    |
| npm           | 10.9.3                                                                     |
| Browser       | Google Chrome 154.0.8037.93, headless                                      |
| Tested loader | Three.js r160 `GLTFLoader`, matching the one imported by the current world |
| Tool          | `@gltf-transform/cli@4.5.1` run with `npx`; not added to the project       |

This pilot uses the [approved T-08.1 baseline](./HT-08-1-3d-baseline.md) as its reference.
It does not replace production assets, modify the frontend, or start T-08.3.

## Sample

Copies of four representative models were processed:

- `Skeleton_Warrior.glb`: skinning and 95 animations;
- `cactus_3.glb`: a static asset whose size is dominated by an embedded texture;
- `Spaceprobe-dec.glb`: a static space asset whose size is dominated by an embedded texture;
- `avatar-low-poly-approved.glb`: 203 skinned meshes, vertex colors, modular contract, and 3 animations.

The originals remain unchanged under `src/assets`. Quantized GLBs were generated temporarily in
`evidence/t-08-2/optimized` for validation but are excluded from the commit. Their sizes, hashes,
loading results, and screenshots are retained as evidence.

## Technique and command

Only vertex attribute quantization was applied. `WEIGHTS_*` was excluded from the pattern.

```powershell
npx --yes @gltf-transform/cli@4.5.1 quantize INPUT.glb OUTPUT.glb `
  --pattern "{POSITION,NORMAL,TEXCOORD_*,COLOR_*}" `
  --quantize-position 14 `
  --quantize-normal 10 `
  --quantize-texcoord 12 `
  --quantize-color 8 `
  --quantization-volume mesh
```

The outputs declare `KHR_mesh_quantization` as a required extension. They do not require Draco,
Meshopt, KTX2, or changes to the current `GLTFLoader`.

| Attribute        | Original               | Quantized                                    |
| ---------------- | ---------------------- | -------------------------------------------- |
| `POSITION`       | `FLOAT` (5126)         | `SHORT` (5122), 14 effective bits            |
| `NORMAL`         | `FLOAT` (5126)         | normalized `SHORT` (5122), 10 effective bits |
| `TEXCOORD_0`     | `FLOAT` (5126)         | `UNSIGNED_SHORT` (5123), 12 effective bits   |
| Avatar `COLOR_0` | `FLOAT` (5126)         | normalized `UNSIGNED_BYTE` (5121), 8 bits    |
| `JOINTS_0`       | `UNSIGNED_BYTE` (5121) | unchanged                                    |
| `WEIGHTS_0`      | `FLOAT` (5126)         | `FLOAT` (5126), not quantized                |

## Size results

| Model                          |                      Original |                     Quantized |                 Reduction | Visual quality                        | Animation OK                     |
| ------------------------------ | ----------------------------: | ----------------------------: | ------------------------: | ------------------------------------- | -------------------------------- |
| `Skeleton_Warrior.glb`         |       4.863.620 B / 4,638 MiB |       3.940.976 B / 3,758 MiB |       922.644 B / 18,97 % | No visible degradation in `Walking_A` | Yes; 95/95 clips pass smoke test |
| `cactus_3.glb`                 |       3.708.692 B / 3,537 MiB |       3.660.620 B / 3,491 MiB |         48.072 B / 1,30 % | No visible degradation                | Not applicable                   |
| `Spaceprobe-dec.glb`           |       2.107.760 B / 2,010 MiB |       2.076.048 B / 1,980 MiB |         31.712 B / 1,50 % | No visible degradation                | Not applicable                   |
| `avatar-low-poly-approved.glb` |       1.916.676 B / 1,828 MiB |         883.792 B / 0,843 MiB |     1.032.884 B / 53,89 % | No visible degradation in `walk`      | Yes; 3/3 clips pass smoke test   |
| **Sample total**               | **12.596.748 B / 12,013 MiB** | **10.561.436 B / 10,072 MiB** | **2.035.312 B / 16,16 %** | —                                     | —                                |

### Repackaging control

glTF Transform reserializes the container even with the non-optimizing `copy` command. To avoid
attributing that entire difference to quantization, a temporary control was run and is not retained
in the repository.

| Model      |    Original | `copy` control |   Quantized | Reduction from rewrite | Incremental reduction vs. `copy` |
| ---------- | ----------: | -------------: | ----------: | ---------------------: | -------------------------------: |
| Skeleton   | 4.863.620 B |    4.517.556 B | 3.940.976 B |                 7,12 % |                          12,76 % |
| Cactus     | 3.708.692 B |    3.708.108 B | 3.660.620 B |                 0,02 % |                           1,28 % |
| Spaceprobe | 2.107.760 B |    2.107.232 B | 2.076.048 B |                 0,03 % |                           1,48 % |
| Avatar     | 1.916.676 B |    1.877.512 B |   883.792 B |                 2,04 % |                          52,93 % |

Control hashes and values were recorded in `t-08-2/copy-control-results.json`, later removed from
the working tree; it remains in Git history (see the evidence
[`README.md`](./evidence/README.md)).

## Structural and functional validation

The complete comparison and hashes were recorded in `t-08-2/pilot-analysis.json`, later removed
from the working tree; it remains in Git history (see the evidence
[`README.md`](./evidence/README.md)). The analysis can be repeated with
[`analyze-pilot.mjs`](./evidence/t-08-2/analyze-pilot.mjs).

The following was confirmed for all four models:

- same triangle and primitive counts;
- preservation of node and mesh names;
- functionally equivalent materials;
- byte-identical embedded images;
- same animation names, channels, interpolations, accessors, and durations;
- `GLTFLoader` r160 loaded both original and quantized files without an additional decoder.

### Animations

- Skeleton: all 95 names and durations were preserved. Animation accessors are numerically
  identical. The smoke test played 95/95 clips in both variants. The screenshot uses `Walking_A`
  at 42% of its `1,0666667223 s` duration.
- Avatar: `idle` (`1,6666666269 s`), `sprint` (`0,875 s`), and `walk` (`1,0416666269 s`) were
  preserved. All three clips passed the smoke test. The screenshot shows `walk` after `0,7 s`.

### Skinning and inverse bind matrices

Byte-for-byte structural equality was not required. With `quantization-volume=mesh`, glTF Transform
duplicated the shared skin to store inverse bind matrices adjusted per mesh:

| Model    | Original skins | Quantized skins | Skinned nodes before/after | Joints                         |
| -------- | -------------: | --------------: | -------------------------: | ------------------------------ |
| Skeleton |              1 |               9 |                      9 / 9 | Same 41 joints in each binding |
| Avatar   |              1 |             136 |                  203 / 203 | Same 18 joints in each binding |

This is an expected structural difference, not a loss of the rig. All skinned nodes retain their
mesh and the same ordered joint set.

`WEIGHTS_0` remained `FLOAT`. In the avatar, its 116.448 values are numerically identical. In
Skeleton, 57 of 20.192 values were reserialized with a maximum difference of
`2,9802322387695312e-8`; weights were not quantized and no deformation was visible.

### Avatar modular contract

Both files were loaded through the production `createModularAvatar` function, not only through a
generic viewer. Original and quantized variants both produced:

- valid modular contract;
- all required slots/names present;
- 12.278 triangles;
- 1 material;
- 1 logical rig;
- zero avatar-validator warnings.

## Official glTF validator

`gltf-transform validate` was run on original and quantized files.

| Model      | Variant   | Errors | Warnings | Infos | Hints |
| ---------- | --------- | -----: | -------: | ----: | ----: |
| Skeleton   | Original  |      0 |        9 |     1 |    58 |
| Skeleton   | Quantized |      0 |        9 |     1 |     0 |
| Cactus     | Original  |      0 |        0 |     0 |     0 |
| Cactus     | Quantized |      0 |        0 |     0 |     0 |
| Spaceprobe | Original  |      0 |        0 |     0 |     0 |
| Spaceprobe | Quantized |      0 |        0 |     0 |     0 |
| Avatar     | Original  |      0 |      203 |     0 |     0 |
| Avatar     | Quantized |      0 |      203 |    67 |     0 |

The `NODE_SKINNED_MESH_NON_ROOT` warnings already exist in the originals and retain the same count.
The quantized avatar adds 67 `UNUSED_OBJECT` infos related to rewritten accessors; they are not
errors and did not prevent loading, animation, or modular-contract validation. They should be
considered a disadvantage of the current pipeline before applying it in bulk.

## Visual evidence

The isolated viewer uses the same `GLTFLoader` r160 as the current world. It renders original and
quantized variants with the same camera calculated from the original bounds. Browser results were
stored in `t-08-2/browser-results/`, later removed from the working tree (see the evidence
[`README.md`](./evidence/README.md)); the reproducible procedure is in
[`viewer.html`](./evidence/t-08-2/viewer.html),
[`serve-pilot.mjs`](./evidence/t-08-2/serve-pilot.mjs) y
[`capture-pilot.mjs`](./evidence/t-08-2/capture-pilot.mjs).

| Model      | Screenshot                                                                         | Different pixels | Mean absolute delta per channel (0–255) | Evaluation                                      |
| ---------- | ---------------------------------------------------------------------------------- | ---------------: | --------------------------------------: | ----------------------------------------------- |
| Skeleton   | [before/after](./evidence/t-08-2/captures/Skeleton_Warrior-comparison.png)         |           1,69 % |                                  0,0077 | No visible deformation or degradation           |
| Cactus     | [before/after](./evidence/t-08-2/captures/cactus_3-comparison.png)                 |           3,32 % |                                  0,0410 | No visible geometry or texture degradation      |
| Spaceprobe | [before/after](./evidence/t-08-2/captures/Spaceprobe-dec-comparison.png)           |           0,57 % |                                  0,0098 | No visible geometry or texture degradation      |
| Avatar     | [before/after](./evidence/t-08-2/captures/avatar-low-poly-approved-comparison.png) |          10,04 % |                                  0,0518 | No visible deformation, banding, or degradation |

Pixel percentages include minimal rasterization and antialiasing differences between two WebGL
contexts. The maximum mean delta is `0,0518` out of 255 (`0,0203 %` of the per-channel range), so
it supports the visual review rather than serving as a definitive perceptual metric.

## Reproduction

1. Create `docs/performance/evidence/t-08-2/optimized` and run the four `quantize` commands above
   on copies of the originals, using the names expected by `viewer.html`.
2. Run `node docs/performance/evidence/t-08-2/analyze-pilot.mjs`.
3. Run `node docs/performance/evidence/t-08-2/serve-pilot.mjs`.
4. In another terminal, run `node docs/performance/evidence/t-08-2/capture-pilot.mjs`.
5. Run `npx --yes @gltf-transform/cli@4.5.1 validate OUTPUT.glb` for each output.
6. Review the four side-by-side screenshots, paying particular attention to skinning, edges,
   textures, and vertex colors.

## Limitations

- The visual review uses one camera per model and headless Chrome with SwiftShader.
- One representative animation per animated model was inspected visually. All clips played in
  the smoke test, but each clip was not captured individually.
- Render performance, GPU usage, and loading time were not measured; this task compares size,
  compatibility, and quality.
- Texture compression, Draco, Meshopt, KTX2, simplification, and polygon reduction were not tested.

## Conclusion and recommendation

`KHR_mesh_quantization` **is useful only for certain asset types**, not as a single general strategy
for all 115 GLBs:

- it is clearly useful for assets dominated by vertex attributes, such as the avatar: `53,89 %`
  total reduction and `52,93 %` incremental reduction over the control, with no visible
  degradation or breakage of the modular contract;
- it provides a moderate benefit for Skeleton: `18,97 %` total and `12,76 %` incremental,
  preserving all 95 animations, although it duplicates skin definitions and requires review of
  rewritten accessors;
- it is insufficient for assets dominated by embedded textures: `1,30 %` for cactus and `1,50 %`
  for Spaceprobe.

The technique can proceed as a segmented candidate for geometry/vertex-heavy models. It does not
justify bulk application to all 115 models without prior classification, and it does not address
the primary source of size in texture-heavy assets. This recommendation does not execute or start
T-08.3.
