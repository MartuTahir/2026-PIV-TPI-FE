# Arcade performance

## Approved visual baseline

Commit `76b2b73edc8d457d35d027534a8cb817f8ad3eca` is the approved artwork and behavior baseline.
Optimizations must preserve image resolution, nearest-neighbor sampling, parallax, effects,
question readability, navigation, accessible feedback, and final-event timing.

## First pass

### Bounded parallax surfaces

Background layers previously extended across the level's parallax travel distance. They now
render within two viewport widths plus the existing 520 px review margin and 2 px seam allowance.
The window advances in whole viewport-sized increments. Its background origin compensates the
offset exactly; the camera transform remains pixel-rounded as before. Texture position and size
therefore stay unchanged. Per-frame movement still uses transforms, not background-position.

The original right edge remains authoritative, including Cemetery's finite grass shoreline.
During CSS-driven review glides, full surfaces remain enabled so the entire interpolated path
stays covered. This deliberate exception preserves the approved transition.

For a **synthetic** 100,522 px layer and a 1,280 px viewport, the window is at most 3,082 px wide:
96.9% less layer width at the same height. This is a geometry comparison, **not measured GPU
memory, frame rate, rasterization time, or a claim that overall performance improves by 96.9%**.
Browsers can tile large surfaces and allocate them differently.

### Offscreen NPC sprite animation

NPC sprite animations pause outside a buffered camera band. Membership changes only when the
camera crosses a viewport boundary, the layout changes, or a review glide begins or ends.
At least one viewport of advance margin plus the sprite size protects visible animation.
Review glides keep sprites running across the interpolated path.

Only the repeating sprite animation pauses. Nodes, answer state, collision geometry, labels,
result feedback, player movement and finale effects remain present. This pass does not virtualize
questions or remove offscreen DOM. CSS animation resumes on the same node instead of restarting
the sprite by removing and recreating it.

## Automated checks

- Pure geometry tests cover forward/backward movement, fractional camera positions, viewport
  boundaries, responsive fractional widths, and finite shorelines.
- Component tests exercise long levels in every configured world at the beginning, middle and
  end. They check bounded layer dimensions, running nearby sprites, paused distant sprites,
  retained NPC nodes, and complete review-glide coverage.
- Actor tests check that pause/resume preserves sprite node identity and accessible outcomes.
- Existing walkway and finale tests protect navigation, delivery and review behavior.
- Japan, Pirate Island and Cemetery finale fixtures complete the parent page's transition from
  delivery feedback to `idle` before expecting a review tour. Their previous fixtures left the
  request in `sending`, although the approved baseline already gated the tour on `idle`. The
  production delivery flow and the tour assertions remain unchanged.

## Runtime validation still required

Browser access to the local origin was denied in this session. No browser trace or notebook FPS
baseline has been recorded. Automated geometry and behavior checks do not substitute for visual
comparison or hardware profiling.

Compare the approved baseline and optimized checkout on the **same notebook, browser, viewport,
power mode and zoom**. Record hardware, integrated/discrete GPU selection and browser version.
Use an isolated baseline checkout; do not reset the working tree to switch revisions.

Capture browser performance traces for each of these cases:

1. Warm-cache walking across a long level in both directions, including ladders and camera-band
   boundaries. Repeat with cold cache to distinguish loading from rendering costs.
2. Short, long and code questions; selecting answers and scrolling with visible action buttons.
3. Delivery and every special finale, especially the lava curtain and rocket particle effects.
4. The automatic correction tour and distant manual review jumps.
5. Resize and zoom, hidden-tab return, reduced motion, keyboard-only navigation and screen readers.

Compare frame times (including p95), long frames, main-thread scripting/layout/paint, layer
dimensions, and memory after repeated world changes. Check screenshots or video for seams,
texture jumps, frozen visible sprites and changed effect timing. Treat 60 FPS as a target to
verify on the selected notebook, not an established result.

## Next candidates after profiling

- Virtualize offscreen decorative stations while keeping answer and interaction state external.
- Schedule finale asset loading/decoding progressively; avoid delaying the event on interaction.
- Evaluate lossless asset compression and transparent-margin trimming with pivot compensation.
- Investigate the remaining world container's compositor surface and permanent `will-change`.
- Separate high-frequency movement updates from unrelated Angular bindings if traces identify
  scripting as the limiting cost.

No resolution reduction, omitted visual effects, lossy artwork conversion or 30 FPS cap is part
of this pass.
