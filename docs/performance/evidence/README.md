# HT-08 evidence

This directory holds the historical evidence of HT-08 (T-08.1 to T-08.5): captures, the pilot and
isolated harnesses, Markdown reports, three JSON files and a compressed archive of the complete
JSON evidence. It describes the corpus of its time
(115 GLB models) and is not regenerated: the current tooling writes new runs to
`scripts/3d/generated/`, never here.

## JSON files that remain

Only the JSON files the current tooling reads are kept, reduced to the fields it uses:

| File                          | Kept fields                                                                     | Read by                                    |
| ----------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------ |
| `browser-baseline.json`       | `coldSummary.worldUsableMs` and `warmSummary.worldUsableMs`                     | `scripts/3d/measure-world-performance.mjs` |
| `t-08-3/corpus-analysis.json` | Corpus totals and hashes; `model` and `sha256` of the 115 models                | `scripts/3d/measure-world-performance.mjs` |
| `t-08-3-1/run-report.json`    | `configurationSha256`; `model`, `action` and `originalSha256` of the 115 models | `scripts/3d/corpus-contract.test.mjs`      |

Each one carries a `trimmed` block with the path, commit, blob, line count and size of the file it
replaces, and the command that recovers it. Do not rename these files or remove the fields above:
the tooling reads them by path.

## JSON files that were removed

Seventeen JSON files that no script reads were removed from the working tree. Their conclusions
are in the HT-08 documents of `docs/performance/`:

- `t-08-2/copy-control-results.json`, `t-08-2/pilot-analysis.json` and the four files of
  `t-08-2/browser-results/`;
- `t-08-3/run-report.json`;
- `t-08-3-1/sample-report.json` and `t-08-3-1/sample-visual-results.json`;
- `t-08-4/original-results.json`, `t-08-4/optimized-results.json`,
  `t-08-4/comparison-results.json`, `t-08-4/visual-review.json`,
  `t-08-4/root-cause-analysis.json`, `t-08-4/isolated-r160-results.json` and
  `t-08-4/isolated-r186-results.json`;
- `t-08-5/browser-remeasurement.json`.

## Recovering the files from the archive

[`archive/ht-08-json-evidence.tar.gz`](./archive/ht-08-json-evidence.tar.gz) holds the twenty JSON
files exactly as they were in commit `1d80e3a`, before they were removed or reduced. Paths inside
the archive are relative to this directory: `t-08-3/run-report.json` in the archive is the former
`docs/performance/evidence/t-08-3/run-report.json`.
[`archive/SHA256SUMS.txt`](./archive/SHA256SUMS.txt) lists the SHA-256 of each file.

Extract into a separate directory, because extracting here would overwrite the three reduced files
the tooling reads. From the repository root:

```sh
mkdir -p /tmp/ht-08-evidence
tar -xzf docs/performance/evidence/archive/ht-08-json-evidence.tar.gz -C /tmp/ht-08-evidence
tr -d '\r' < docs/performance/evidence/archive/SHA256SUMS.txt | (cd /tmp/ht-08-evidence && sha256sum -c -)
```

Every line of the last command must end in `OK`. The files in the archive use LF line endings, as
they are stored in Git. The `.gitattributes` file of the `archive` directory keeps the archive and
its manifest byte-identical on every platform.

## Recovering a file from Git history

Every JSON file of this directory, removed or reduced, is complete in commit `1d80e3a`:

```sh
git show 1d80e3a0a61418df59f9125dcf7d36d1de37b22f:docs/performance/evidence/<file>
```

Eleven of those files had already been compacted in that commit. Each of them carries an `original`
block (path, commit and blob) that points to its uncompacted version, and the README of that commit
explains how to read them:

```sh
git show 1d80e3a0a61418df59f9125dcf7d36d1de37b22f:docs/performance/evidence/README.md
```
