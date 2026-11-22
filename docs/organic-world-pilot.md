# Organic hex worlds

For the current gameplay architecture, HUD behavior and regression commands, see
[Organic worlds and gameplay](roadmap/world-generation-and-gameplay.md).

The opt-in development viewer uses the real `World3dService`, original beveled hex assets,
character controller and biome models. Its lesson data is a fixture. The normal course world route
uses organic generation for all ten biomes: meadow, desert, Japan, snow, lava, space, zombie,
cemetery, cyberpunk and pirate. No special preview URL or query is required.

Each biome has its own scene footprints, ground palette, elevations and feature areas: clearings
and orchards, oases and dune camps, temple gardens, frozen lakes, volcanic pools, lunar craters,
overgrown yards, crypt gardens, neon plazas and tidal lagoons. Original biome models and effects
remain in use. Terrain keeps the original beveled hex assets.

Zombie scenery leaves more open ground, with small junk, sparse dead trees and limited fires and
characters. Street lights use a separate roadside placement pass: roughly one per ten nodes,
at least nine hexes apart, facing the path and scaled below the original full-size props. They
never enter the vegetation pool (the substring `tree` in `street-light` previously caused that).

Cyberpunk uses the same roadside separation instead of scattering streetlights as vegetation.
Playable high-rises have height limits without widening their footprints, with a taller final
landmark. Brighter night fill and pavement retain the dark city atmosphere. Ground-following cyan
strips trace the roads, and six reused, shadow-free point lights illuminate nearby streetlights as
the player moves. FX OFF removes those light/glow effects while retaining a subdued route guide.

Buildings use measured, rotated footprints for movement, route planning and interaction distances.
Decorative houses are solid too; torii gates and open arches remain passages. Roofs no longer rely
on a small fixed collision circle. The original circular obstacles remain supported for other props.

## Local viewer

If Docker Desktop kills the Angular process during a rebuild, the app can run from the same
Windows checkout with `npm start -- --host 0.0.0.0 --port 4200 --poll 2000 --no-prebundle`.
Point nginx's `front_webapp` upstream to the Docker-reachable Windows host on that internal port
and stop the duplicate `webapp` container. Keep the public edge on **7242** and preserve its
API routes. The preview container below can continue running independently.

The configured local stack runs the viewer in `front-local-world-pilot`, sharing the mesh network
with nginx. Restart that existing container with:

```powershell
docker start front-local-world-pilot
```

For a fresh development setup, first start the normal stack and install its frontend dependencies.
From the frontend checkout, create the viewer using the same dependency volume:

```powershell
$pilotCheckout = (Get-Location).Path
docker run -d --name front-local-world-pilot --restart unless-stopped `
  --network container:front-local-mesh-1 --workdir /app `
  --mount "type=bind,source=$pilotCheckout,target=/app" `
  --mount "type=volume,source=front-local_fe-node_modules,target=/app/node_modules" `
  -e WORLD_PILOT_HOST=0.0.0.0 node:22-alpine node scripts/3d/preview-organic.mjs
```

The active local nginx configuration needs this development-only location:

```nginx
location /world-pilot/ {
    proxy_pass http://127.0.0.1:5191;
    include /etc/nginx/conf.d/proxy-common.inc;
    proxy_set_header Host $host;
    proxy_read_timeout 1h;
    proxy_send_timeout 1h;
}
```

The current workspace mounts that file from `templates/nginx/default.conf`. Check the edge's
actual mounts when using another local runner. Reload nginx after validating with `nginx -t`.

Alternatively, run the viewer directly from the frontend checkout and route the local edge to its
reachable host address:

```powershell
node scripts/3d/preview-organic.mjs
```

The local edge exposes it through the existing public port:

`http://localhost:7242/world-pilot/japan?layout=organic&biome=japan&nodes=10`

Use any biome name above and `nodes=100` for the large examples. Movement and camera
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
$env:WORLD_QA_BIOMES='meadow,desert,japan,snow,lava,space,zombie,cemetery,cyberpunk,pirate'
$env:WORLD_QA_COUNTS='10,100'
$env:WORLD_QA_OUTPUT='test-results/organic-pilot'
$env:WORLD_QA_BASE_URL='http://localhost:7242/world-pilot/'
node scripts/3d/check-world-environment.mjs
```

This creates desktop, overview and mobile captures with a JSON report of movement, measured building
collisions, water coverage, rendering and browser errors. Without `WORLD_QA_BASE_URL`, the check
starts an isolated viewer. Captures live in the ignored `test-results/organic-pilot/` folder.
