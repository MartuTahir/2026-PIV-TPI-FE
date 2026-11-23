# T-08.3 — Reproducible GLB optimization

## Scope

This task defines a reproducible, selective `KHR_mesh_quantization` process for the 115 GLB files
under `src/assets`. It does not replace production assets. Generated GLB files remain under the
controlled and ignored `docs/performance/evidence/t-08-3/generated` directory.

The classification follows the approved T-08.2 conclusion: quantization is useful for assets whose
size is driven by vertex attributes, but it must not be applied automatically to texture-dominated
or structurally sensitive assets.

## Commands

Analyze the corpus and refresh the compact JSON and Markdown reports:

```powershell
node scripts/3d/optimize-glb-corpus.mjs analyze
```

Print the exact planned action for every GLB without writing reports or generated models:

```powershell
node scripts/3d/optimize-glb-corpus.mjs dry-run
```

Generate and validate outputs after explicit approval:

```powershell
node scripts/3d/optimize-glb-corpus.mjs run --confirm-run
```

`run` deliberately refuses to start without `--confirm-run`.

## Classification

Safety rules take precedence over estimated savings:

1. Models containing skinning, animations, morph targets, sparse accessors, external images, or
   sensitive packaging are assigned to `manual-review`.
2. Remaining self-contained static models with `texturePayloadPercent > 50` are assigned to
   `skip-texture-dominated`.
3. Remaining models with `estimatedSavingsPercent < 10` are assigned to `skip-low-yield`.
4. Other self-contained static models are assigned to `quantize`.

The thresholds fall inside empty intervals observed in the corpus:

- texture payload: no safe model occurs between 26.17% and 76.39%;
- estimated saving: no eligible model occurs between 0.72% and 25.35%.

Estimated savings are a classification signal based on attribute storage widths, not a promise of
the final file size. The run report records actual output sizes.

## Approved transformation

The process pins `@gltf-transform/cli@4.5.1` and executes only the repository command below:

```powershell
npx --yes @gltf-transform/cli@4.5.1 quantize-conservative INPUT.glb OUTPUT.glb `
  --config scripts/3d/gltf-transform.config.mjs
```

The config applies the approved position 14, normal 10, texture-coordinate 12, color 8, and
per-mesh quantization parameters. It explicitly disables the transform's optional cleanup and
weight normalization, because the stock CLI command enables broad cleanup internally. It then
disposes only original accessors that quantization replaced and left unreferenced; this is required
to avoid retaining both the old and quantized vertex buffers. Materials, skins, and all other graph
properties are preserved. `WEIGHTS_*` are excluded. The process does not simplify geometry,
transform textures, resample animations, or use `join`, `flatten`, `prune`, `dedup`, `weld`, Draco,
Meshopt, or KTX2.

Generated JSON and Markdown reports are formatted reproducibly with pinned `prettier@3.9.8`.

## Output safety and idempotence

- Originals are read from `src/assets` and are never output targets.
- Every original receives a SHA-256 hash during analysis.
- The complete original inventory receives a deterministic SHA-256 hash.
- Generated paths mirror the source hierarchy under the controlled `generated` directory.
- Files are written to a temporary path and renamed only after the CLI succeeds.
- A generated file is reused only when its original hash, output hash, path, and configuration
  manifest match.
- Existing files without a matching manifest cause a clear failure and are not overwritten.
- All 115 original hashes are verified again after a run.
- The local `.gitignore` prevents generated GLB files and manifests from entering a commit.

## Validation

For every generated output, `run` verifies:

- the GLB container can be parsed;
- the official validator reports zero errors;
- the original and output load with the project's `GLTFLoader` from Three.js `0.186.0`;
- vertices, triangles, primitives, node names, mesh names, functional material properties,
  embedded images, animation metadata, and skin joint sets are preserved;
- `KHR_mesh_quantization` is required by the output;
- skin and joint counts are recorded in the compact run report;
- the original corpus remains byte-identical by SHA-256.

Any failure identifies the model and cause and stops the run. Production assets remain untouched.

## Reports

`analyze` writes:

- `docs/performance/evidence/t-08-3/corpus-analysis.json`;
- `docs/performance/evidence/t-08-3/classification-proposal.md`.

After an approved execution, `run` writes:

- `docs/performance/evidence/t-08-3/run-report.json`;
- `docs/performance/evidence/t-08-3/run-report.md`;
- ignored GLB outputs and `run-manifest.json` under `generated`.

Of these historical reports, the working tree keeps both Markdown files and
`corpus-analysis.json` reduced to the path and hash of each model; `run-report.json` was removed.
The complete files remain in Git history (see the evidence [`README.md`](./evidence/README.md)).

Each per-model report row contains the model, profile, action, reason, original size, output size,
reduction, and status. Reports contain summaries and hashes rather than complete glTF structures.

## Limitations

- The analysis estimate does not include container reserialization effects.
- External image packaging is not rewritten automatically.
- Sensitive models remain unmodified until separately reviewed.
- Full frontend visual captures belong to T-08.4.
- Browser loading requires Chrome; set `CHROME_PATH` when Chrome is not in a standard location.
