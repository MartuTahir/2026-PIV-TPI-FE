# Request for corrected production sprites

Correct isla_pirata_sprites_produccion.zip and return a v2 ZIP preserving paths and filenames where possible. Frontend layout is being handled separately.

1. Remove red/yellow fringes and unrelated pixels. Inspect on white, black and navy #1B2030.
2. Supply the missing cannon. cannon_balls.png currently contains only cannonballs. Provide the combined cannon and balls or add cannon.png with documented anchors.
3. Repair repetition seams for edge_top, edge_bottom, edge_left, edge_right and title_center. Keep continuous texture, silhouette and thickness across repetitions and connections to corners. Exact endpoint inequality alone is not a visual seam verdict: also show tiled strips at actual scale.
4. Preserve the approved artistic detail and palette. Do not remove silhouette details to hide fringes or bake in backgrounds.
5. Keep canvas dimensions, scale and anchors where possible. Record actual changes in manifest.json.

Evidence must use the final PNGs: six repetitions per edge, a wide/short and a tall frame, enlarged joins, decorations on all three backgrounds, and measured manifest dimensions. Question text, title placement and actions are handled by the frontend. Do not substitute screenshots or conceptual sheets for production assets.
