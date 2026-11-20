# Organic hex world pilot

The opt-in development viewer uses the real `World3dService`, original beveled hex assets,
character controller and biome models. Its lesson data is a fixture. The pilot covers Japan,
snow and lava; the normal course route keeps its current generator until visual review.

## Local viewer

Start the internal viewer from the frontend checkout:

```powershell
node scripts/3d/preview-organic.mjs
```

The local edge exposes it through the existing public port:

`http://localhost:7242/world-pilot/japan?layout=organic&biome=japan&nodes=10`

Use `biome=snow` or `biome=lava`, and `nodes=100` for the large examples. Movement and camera
controls come from the game. The caption identifies the fixture and node count.

`WORLD_PILOT_PORT` configures the internal server (default 5191). `WORLD_PILOT_HOST` defaults
to loopback; use the host's reachable bind address when the local nginx runs in Docker.
The local edge's `/world-pilot/` location must preserve that prefix and forward WebSocket
upgrades to this server. Application and API requests retain their existing routes.

## Generation and terrain

- `genOrganicSectionWorld(section, subjectId, options)` keeps educational content, prerequisites,
  models, rewards and portals. Scene footprints and orientations vary with a deterministic seed.
- Optional `options.previous` preserves node and attachment assignments during edits, including
  removals. Append-only generation preserves existing destinations without this argument.
  This is a layout reconciliation input, not server-side persistence.
- `WorldLayout.terrain` carries per-hex elevations, surfaces, scenes and stair edges. Shared
  sampling drives road geometry, actors and navigation. Legacy layouts omit it.
- Repeated original hex pieces use instances. Inclined road geometry is batched separately.
  Renderer teardown owns the generated buffers and cloned materials, while the asset cache
  retains the original geometry, materials and textures.

## Verification

Generator checks cover 1, 5, 10, 50, 100 and 200 nodes, connectivity, spacing, content preservation,
determinism, growth and removals. Controller checks walk the approaches of elevated buildings.

```powershell
$env:WORLD_QA_LAYOUT='organic'
$env:WORLD_QA_BIOMES='japan,snow,lava'
$env:WORLD_QA_COUNTS='10,100'
$env:WORLD_QA_OUTPUT='test-results/organic-pilot'
node scripts/3d/check-world-environment.mjs
```

This creates desktop, overview and mobile captures with a JSON report of movement, water coverage,
rendering and browser errors. Captures live in the ignored `test-results/organic-pilot/` folder.
