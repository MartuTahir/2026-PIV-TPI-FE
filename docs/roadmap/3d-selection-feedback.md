# 3D selection and unlock feedback

Selection is a steady sky-blue marker (`#38bdf8`). In the archipelago it follows
the selected unit or subsection, independently of the boat's current dock. The
selection is reapplied when progress rebuilds the islands, and clearing the card
clears its marker. Node links and clicks select a node while preserving the
existing automatic walk along the road.

Unlocks use a separate green marker (`#22c55e`). The existing camera transition
and celebration runner continue to show newly unlocked targets one at a time.
The temporary ring fades and is disposed when its celebration ends; it never
replaces or clears selection. Reduced motion and Escape retain their existing
behavior. Teardown releases the selected node's geometry and material too.

Camera choices already live in Settings. The HUD's existing height and panel
offsets are retained, as are keyboard shortcuts and the text alternatives for
selection and unlock feedback.

## Manual acceptance

1. Select a different unit, then a subsection: its sky-blue halo stays while the
   boat moves and after a progress refresh. Close its card: the halo disappears.
2. Click a node in the list: the character walks and its sky-blue ring remains
   after moving the pointer away. Repeat the click after interrupting the walk.
3. Complete a node that unlocks several others: the camera visits them in order,
   with a temporary green pulse and the existing translated announcement.
4. Verify the selected marker remains after the last green pulse disappears.
5. Open Settings and change all three camera modes. The HUD has no dedicated
   camera buttons and retains its height. Check a narrow viewport and 200% zoom.
6. With reduced motion enabled, verify there is no unlock camera trip and the
   temporary announcement still finishes. Escape cancels pending celebrations.
