# Arcade matching props

Each roadmap world has a matching item and base at `arcade/<world>/props/matching-item.png`
and `matching-base.png`. The PNGs were generated from the approved visual concepts and adapted
with nearest-neighbor scaling to the existing 28 × 22 and 26 × 30 transparent sprite canvases.
The original `box.png` and `barrel.png` are retained.

The visible base is bottom-aligned in its canvas. `matchingBaseHeight` records its visible height
in prop pixels so the placed item and the base label are aligned with the art. Scenes without this
setting retain the previous 30-pixel contact height. The matching codes remain rendered by the
component rather than embedded in the artwork.

Space uses the existing violet lunar ground and the scene palette. The objects are artwork only;
matching rules, responses and replay order are unchanged.
