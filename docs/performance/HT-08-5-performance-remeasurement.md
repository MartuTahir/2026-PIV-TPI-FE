# T-08.5 — 3D world performance remeasurement

## Outcome

The corrected 37-model quantization set reduces the complete 115-GLB corpus from 53,136,652 bytes to 51,051,564 bytes, a reduction of 2,085,088 bytes (3.9240%). Under the same world-loading methodology used in T-08.1, the observed median time until the world was ready and usable decreased from 41,656.6 ms to 12,373.9 ms for cold loading and from 7,528.9 ms to 5,369.4 ms for warm loading.

These are measured improvements for the documented local test conditions. In particular, the cold scenario includes uncontrolled access to the Three.js modules hosted by `unpkg.com`, as T-08.1 did, so its timing should not be interpreted as a guarantee for every network or machine.

## Comparison with T-08.1

The median is the primary timing value, matching the baseline. No samples were removed.

| Metric         |             T-08.1 before |              T-08.5 after |            Improvement |
| -------------- | ------------------------: | ------------------------: | ---------------------: |
| Total GLB size | 53,136,652 B (50.675 MiB) | 51,051,564 B (48.687 MiB) |  2,085,088 B (3.9240%) |
| Cold load time |               41,656.6 ms |               12,373.9 ms | 29,282.7 ms (70.2955%) |
| Warm load time |                7,528.9 ms |                5,369.4 ms |  2,159.5 ms (28.6828%) |

The size comparison covers all 115 GLBs. The optimized mix contains the 37 corrected T-08.3.1 outputs and the 78 unchanged originals. Within the processed subset itself, T-08.3.1 reduced 6,677,108 bytes to 4,592,020 bytes (31.2274%).

## Test input and safety

The T-08.3.1 pipeline was run with its approved configuration and produced 37/37 outputs successfully. It reported zero processing, bounds, glTF Validator, and GLTFLoader failures. No additional optimization was applied.

The 37 generated outputs were substituted into `src/assets` only long enough to create the production build. The other 78 GLBs remained unchanged. Immediately after the build, the reversible staging process restored the originals and verified all 115 source hashes. The built artifact retained the 37+78 mix for measurement and was mounted read-only in Nginx.

Inventory checks returned:

| Inventory                                  | GLBs |      Bytes |
| ------------------------------------------ | ---: | ---------: |
| Original `src/assets/roadmap`              |  115 | 53,136,652 |
| Measured build, 37 optimized + 78 original |  115 | 51,051,564 |

At the end of the task, `src/assets` contained the original 115/115 hashes. No generated GLB is intended for version control.

## Methodology

The procedure intentionally reproduces T-08.1:

- production build generated with Node 22.22.3 and npm 10.9.3;
- `dist/app/browser` served read-only by `nginx:1.27-alpine` with the repository's `nginx.conf` on local port 4200;
- direct scene URL: `http://127.0.0.1:4200/assets/roadmap/world-3d/index.html`;
- Google Chrome 154.0.8037.93 in new headless mode;
- viewport of 1,440 × 900 CSS pixels with device scale factor 1;
- no network or CPU throttling;
- the existing `setSections` contract populated with six deterministic empty sections: Desert, Forest, Sandstone, Snow, Nether, and Space;
- usable time measured from the navigation's `Performance.timeOrigin` to the first existing `tutorialScene` message with `ready === true` and `busy === false`;
- five cold runs in independent processes and profiles with `Network.setCacheDisabled=true`;
- one persistent warm profile with cache enabled, one excluded warm-up navigation, and five measured navigations;
- local and session storage cleared between navigations while the HTTP cache remained available for warm runs.

The directly measured `src/assets/roadmap` scene subtree is unchanged between the T-08.1 baseline commit and the current `develop` base, apart from the temporary 37-file substitution described above. Angular authentication, backend calls, and the application shell remain excluded from both measurements.

The procedure is implemented in [`measure-world-performance.mjs`](../../scripts/3d/measure-world-performance.mjs). With the optimized build already served at the expected URL, it can be reproduced with:

```bash
node scripts/3d/measure-world-performance.mjs --confirm-run
```

## Detailed results

### Cold runs

| Run    | World usable | Requests | Model requests | CDP transferred |
| ------ | -----------: | -------: | -------------: | --------------: |
| Cold 1 |  12,373.9 ms |      203 |             32 |    12,480,211 B |
| Cold 2 |  11,792.7 ms |      203 |             32 |    12,480,269 B |
| Cold 3 |  11,585.1 ms |      203 |             32 |    12,480,319 B |
| Cold 4 |  23,357.8 ms |      203 |             32 |    12,480,273 B |
| Cold 5 |  27,426.2 ms |      203 |             32 |    12,480,192 B |

- Median: **12,373.9 ms**.
- Average: 17,307.1 ms.
- Range: 11,585.1–27,426.2 ms.
- Median CDP transfer: 12,480,269 bytes, compared with 13,894,621 bytes in T-08.1.

### Warm runs

The excluded warm-up navigation reached usable state in 16,958.9 ms.

| Run    | World usable | Requests | Model requests | CDP transferred |
| ------ | -----------: | -------: | -------------: | --------------: |
| Warm 1 |  11,346.3 ms |      187 |             33 |       100,506 B |
| Warm 2 |   6,917.9 ms |      187 |             33 |       100,506 B |
| Warm 3 |   5,369.4 ms |      199 |             34 |       100,887 B |
| Warm 4 |   4,309.3 ms |      203 |             32 |       100,506 B |
| Warm 5 |   5,329.9 ms |      203 |             32 |       100,506 B |

- Median: **5,369.4 ms**.
- Average: 6,654.6 ms.
- Range: 4,309.3–11,346.3 ms.
- Median CDP transfer: 100,506 bytes, unchanged from T-08.1 because the HTTP cache served the resource bodies.

## Errors and interpretation

Across the ten measured runs there were:

- 0 HTTP errors;
- 0 network failures;
- 0 JavaScript exceptions;
- the same two existing overlap diagnostics recorded once per run in the T-08.1 evidence.

The request counts and workload remain consistent with the baseline. The 3.9240% complete-corpus size reduction and the lower cold transfer volume directly support a smaller payload. Load time also depends on parsing, scene construction, GPU work, local machine scheduling, and the uncontrolled external module requests. For that reason, the table reports the observed end-to-end improvement without claiming that file-size reduction alone explains the entire timing difference.

The compact raw measurements, individual samples, summaries, errors, and baseline references were stored in `t-08-5/browser-remeasurement.json`, later removed from the working tree; it remains in Git history (see the evidence [`README.md`](evidence/README.md)).
