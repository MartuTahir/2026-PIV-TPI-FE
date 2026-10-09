# HT-08 evidence: compacted JSON files

The JSON files in this directory are the historical evidence of HT-08 (T-08.1 to T-08.5). They
describe the corpus of their time (115 GLB models) and are not regenerated: the current tooling
writes new runs to `scripts/3d/generated/`, never here.

Eleven of the twenty JSON files were compacted to keep the repository small. No measurement,
median, performance sample, hash, bounds delta, tolerance or validation result was changed or
removed. What was removed is either rebuilt exactly by rules written inside each file, or
intermediate detail that no document, script or conclusion uses.

## Reading a compacted file

Each compacted file carries one block with `original` (path, commit, blob, line count and size of
the complete file) and the rules needed to read it:

- `sharedByEveryRun`, `sharedByEveryQuantizedModel`, `sharedByEveryCorpusModel`, `constantFields`:
  values that were identical in every entry and are stored once.
- `defaults`: the value of a field when an entry omits it.
- `derivedFields`: fields computed from other fields of the same entry, with the formula.
- `attributeProfiles`, `semanticsProfiles`: repeated objects stored once and referenced by name.
- `removedFields` and the `…Sha256` values: detail that is no longer in the file, with the hash
  of the removed value so it can be checked against Git history.

## Files that depend on another file

Four compacted files are read together with another file of this directory:

- `t-08-3/run-report.json` and `t-08-3-1/run-report.json` take `profile`, `reason` and
  `originalBytes` of each model from `t-08-3/corpus-analysis.json` (`profile`, `reason` and
  `fileBytes` of the same model). Each report names that file in `compaction.identityFieldsSource`.
- `t-08-3-1/sample-visual-results.json` and `t-08-4/isolated-r186-results.json` take the node list
  of each sample model from `t-08-4/isolated-r160-results.json`. Each one names that file in
  `nodeRecordDetail.nodeListSource`.

Keep these files together: moving or changing `t-08-3/corpus-analysis.json` or
`t-08-4/isolated-r160-results.json` leaves the files that refer to them incomplete.

## Recovering the complete original

Run the command in the `recover` field, or build it from `original`:

```sh
git show <original.commit>:<original.path>
```

The blob id in `original.blob` identifies exactly the same content
(`git cat-file -p <original.blob>`).

## What changed in each file

| File                                           | Removed or factored out                                                                                                                               | Still recoverable from the file?                   |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `browser-baseline.json`                        | Per-request capture of the 17 runs (2,932 entries); values identical in every run stored once                                                         | Shared values yes; request capture from Git        |
| `t-08-2/browser-results/Skeleton_Warrior.json` | Second copy of the 95 animation names                                                                                                                 | Yes                                                |
| `t-08-3/corpus-analysis.json`                  | Constant fields, default values, computed fields and repeated attribute objects of the 115 models                                                     | Yes, exactly                                       |
| `t-08-3/run-report.json`                       | Fields repeated from the corpus analysis, null fields, and results identical in all 37 quantized models                                               | Yes, exactly                                       |
| `t-08-3-1/run-report.json`                     | Same as above, plus the raw original/output bounds of the 37 quantized models (tolerances and deltas are kept)                                        | Raw bounds from Git; everything else yes           |
| `t-08-3-1/sample-visual-results.json`          | Per-node transform records of the three sample models                                                                                                 | Deltas and hashes yes; records from Git            |
| `t-08-4/isolated-r160-results.json`            | Per-node transform records of the three sample models                                                                                                 | Deltas, hashes and node list yes                   |
| `t-08-4/isolated-r186-results.json`            | Per-node transform records of the three sample models                                                                                                 | Deltas and hashes yes; records from Git            |
| `t-08-4/original-results.json`                 | Duplicate URL lists, `loaded: true` on every model, per-model load duration; biome URL lists stored as a common list plus the additions of each biome | URL sets yes; request order and durations from Git |
| `t-08-4/optimized-results.json`                | Same as `original-results.json`                                                                                                                       | Same as `original-results.json`                    |
| `t-08-5/browser-remeasurement.json`            | Second copy of the tutorial timings of each run; values identical in every run stored once                                                            | Yes                                                |

The complete raw bounds of the three corrective-sample models remain in
`t-08-3-1/sample-report.json`, which was not modified.

The other nine JSON files are unchanged.
