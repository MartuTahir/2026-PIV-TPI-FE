# Approved 3D corpus tooling (post T-08.7)

The current corpus contains 110 original GLB files. T-08.7 intentionally removed
five models from the historical 115-model corpus. Historical HT-08 documents,
reports and captures remain immutable; their counts describe their original runs.

## Corpus contract

`corpus-manifest.json` contains only the schema version, corpus identifier,
T-08.7 reference and pairs of repository-relative paths and SHA-256 hashes.
All four entry points share `corpus-contract.mjs`. Validation rejects missing,
additional, duplicate or modified files, including same-count substitutions.
Symlinks within controlled asset/output paths are rejected.

Counts are derived from the manifest and the existing classifier, not patched
numeric expectations. Current actions are 34 quantize, 12 skip-texture-dominated,
0 skip-low-yield and 64 manual-review. Classifications, optimization configuration,
CLI version and conservative quantization parameters are unchanged.

A future corpus change requires explicit review of the paths/hashes, a new corpus
identifier, and the tests below. The scripts never automatically approve the
filesystem they discover. Do not regenerate the manifest merely to silence errors.

## Read-only analysis

From the repository root:

```sh
node scripts/3d/optimize-glb-corpus.mjs dry-run --run-id review-01
```

This validates every original hash and prints each action, reason and exact output
command without writing anything. Without a run ID, paths use a DRY-RUN placeholder.

## New executions

Every writing command needs an explicit run ID. Optimizer commands create a new
run directory exclusively; an existing ID fails rather than overwriting/resuming it.
Use different IDs for analysis-only, sample and complete runs.

```sh
node scripts/3d/optimize-glb-corpus.mjs analyze --run-id analysis-01
node scripts/3d/optimize-glb-corpus.mjs sample --confirm-run --run-id sample-01
node scripts/3d/optimize-glb-corpus.mjs run --confirm-run --run-id validation-01
```

All new artifacts go under
`scripts/3d/generated/<corpus-id>/<run-id>/`, which is Git-ignored.
No entry point writes into `docs/performance/evidence/`.
Context records bind corpus ID, manifest digest, configuration digest, normalized
configuration-file digest and run ID. Reports also bind the analysis digest.
Output paths must belong to that exact run and output bytes must match their hashes.
An analysis-only or partial/sample run cannot be used as a completed corpus report.

Generated artifacts are temporary and must not be staged automatically. Review
their size and relevance before proposing any new versioned evidence.
JSON writes have a 1 MiB safety ceiling: oversized reports fail without truncating
data or overwriting a previous report. This is a temporary-output safety limit,
not permission to version large evidence; the 500-line/100-KB review rule still applies.

## Temporary staging and recovery

The following commands deliberately replace originals temporarily and must only
be used in an authorized validation worktree after a complete optimizer run:

```sh
node scripts/3d/stage-quantized-assets.mjs apply --run-id validation-01
node scripts/3d/validate-frontend-glb.mjs capture optimized --run-id validation-01
node scripts/3d/stage-quantized-assets.mjs restore --run-id validation-01
node scripts/3d/stage-quantized-assets.mjs status --run-id validation-01
```

Apply preflights all original/output hashes before copying. Backups are verified,
then an atomic recovery state is persisted before the first replacement.
A shared exclusive lock prevents concurrent staging across run IDs.
Apply errors attempt automatic rollback; recovery failures retain state and lock.
Recovery copies do not depend on writing an intermediate status update. A process
kill, lost backups or disk/permission failures during recovery cannot guarantee
automatic restoration: retain the run directory, resolve the failure and run restore.
Restore preflights every backup and verifies the complete original manifest.
It does not depend on the generated outputs or run report still existing.
Do not delete the generated directory or backups while a swap is active.
`plannedReplacements` is the plan size; `completedReplacements` counts actual copies.

Capture the original variant before apply, then the optimized variant with the
same run ID. Captures validate both local and HTTP-served GLB hashes before Chrome
starts. `compare --run-id validation-01` requires results from the same run/report;
gallery count derives from the candidate list.
The isolated comparison command reuses the historical harness read-only and
redirects its generated-model fetches to outputs from the selected run.

Measurement uses the existing workload and cold/warm methodology:

```sh
node scripts/3d/measure-world-performance.mjs --confirm-run --run-id validation-01
```

Before measurement, restore source originals after building the temporary optimized
mix. The command verifies source originals, the exact built mix under
`dist/app/browser/assets`, and all served model hashes. Counts alone are insufficient.
Historical T-08.1 timings remain a reference, but post-T-08.7 timing differences
cannot be attributed solely to quantization because the corpus changed.

## Regression checks

```sh
node --test scripts/3d/corpus-contract.test.mjs
npm run verify
npm run build:prod
git diff --check
```

The Node tests exercise classification and hashes on the real corpus. Mutation and
rollback tests use isolated OS-temporary copies, never repository GLB files.
Synthetic outputs test orchestration; they do not establish new optimizer,
validator, loader or visual results. The real-original rollback test restores all
110 copied originals by hash. Dry-run tests snapshot assets, historical evidence
and tooling to detect writes. Production checks use the project's supported Node
version without changing dependencies.
