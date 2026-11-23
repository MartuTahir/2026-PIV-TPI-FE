# T-08.3.1 — Quantization pipeline fix

## Conclusion

The T-08.3 quantization technique and its approved conservative parameters remain unchanged. This corrective task fixes the tooling integration defect that caused incorrect spatial bounds in some outputs. With the corrected pipeline, the three-model sample and all 37 approved candidates pass structural, bounds, validator, and GLTFLoader checks.

## Root cause

The previous custom configuration resolved `@gltf-transform/functions` through CommonJS while the glTF Transform CLI and loaded document used ESM classes. Internal checks such as `parent instanceof Node` therefore compared objects created by different module instances. POSITION attributes were quantized, but some required compensating transforms were skipped, changing model scale, center, and bounds.

Both Three.js r160 and Three.js 0.186.0 reproduced the malformed output, confirming that the defect was in the quantization pipeline rather than the production loader or world assembly.

## Correction

The tooling now imports the ESM entry for `@gltf-transform/functions` colocated with the pinned `@gltf-transform/cli@4.5.1`. The command, attribute pattern, bit depths, mesh quantization volume, and all exclusions approved in T-08.2 and T-08.3 remain unchanged.

No polygon simplification, texture conversion, animation resampling, join, flatten, prune, weld, Draco, Meshopt, or KTX2 processing was added. `WEIGHTS_*` remains excluded.

## Blocking bounds validation

Every generated candidate is compared with its original using world-space scene bounds. The blocking checks cover:

- center X/Y/Z;
- size X/Y/Z;
- effective spatial scale, measured as the Euclidean length of the size vector.

Each value must remain within `max(0.00001, reference × 0.0001)`: an absolute tolerance of `1e-5` and a relative tolerance of `1e-4` (0.01%). The relative tolerance is slightly larger than one 14-bit POSITION quantization step (`1 / 16383`) while remaining small enough to reject the scale and bounds corruption found by T-08.4. A model exceeding the tolerance is marked `failed`.

## Corrective sample

| Model                       |  Original |    Output | Reduction | Bounds | Validator | GLTFLoader | Visual comparison |
| --------------------------- | --------: | --------: | --------: | ------ | --------- | ---------- | ----------------- |
| `desert_voxel_low_poly.glb` | 115,636 B |  79,184 B |  31.5231% | Pass   | 0 errors  | Pass       | Equivalent        |
| `earth-dec.glb`             |  57,512 B |  41,720 B |  27.4586% | Pass   | 0 errors  | Pass       | Equivalent        |
| `snowman.glb`               | 176,156 B | 139,528 B |  20.7929% | Pass   | 0 errors  | Pass       | Equivalent        |

The sample uses the same camera, scale, illumination, and transform for each original/output pair. Scale, position, and composition remain visually preserved. Detailed bounds and structural checks were recorded in `sample-report.json`, with the visual result in `sample-visual-results.json`; both were later removed from the working tree and remain in Git history, as described in the evidence [`README.md`](evidence/README.md). The visual comparison is in [`sample-visual-comparison.png`](evidence/t-08-3-1/sample-visual-comparison.png).

## Full candidate result

- Models analyzed: 115/115.
- Approved candidates processed: 37/37.
- Processing failures: 0.
- Bounds failures: 0.
- glTF Validator failures: 0.
- GLTFLoader failures: 0.
- Original candidate size: 6,677,108 B.
- Corrected output size: 4,592,020 B.
- Reduction: 2,085,088 B (31.2274%).
- Original asset hashes unchanged: 115/115.

The validation also confirms preservation of geometry counts, material definitions, node and mesh names, images, animations, skin joint sets, and weight data where applicable. The results are summarized in [`run-report.md`](evidence/t-08-3-1/run-report.md). [`run-report.json`](evidence/t-08-3-1/run-report.json) now keeps only the configuration hash and the action and original hash of each model; its complete version, with the bounds tolerance and deltas of every quantized model, remains in Git history, as described in the evidence [`README.md`](evidence/README.md).

## Reproduction

Run the controlled corrective sample:

```bash
node scripts/3d/optimize-glb-corpus.mjs sample --confirm-run
```

Run all 37 candidates selected by the existing T-08.3 classification:

```bash
node scripts/3d/optimize-glb-corpus.mjs run --confirm-run
```

Generated GLBs remain in the ignored evidence output directory and are not versioned. The corrected reports are written under `docs/performance/evidence/t-08-3-1/`; the historical T-08.3 reports remain unchanged.

## Production safety

The 115 source GLBs were verified by SHA-256 after validation and all hashes matched. No production assets were replaced. `src/app`, `src/assets`, `package.json`, and `package-lock.json` remain unchanged, and no production Angular, CSS, Three.js, or GLTFLoader configuration was modified.
