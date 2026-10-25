# Unified graph editor — implementation handoff

Branch: `feature/roadmap-unified-editor`. Base: the documentation cherry-pick `0182d705a`. The intended product is specified in [graph-editor-requirements.md](graph-editor-requirements.md) and [graph-editor-handoff.md](graph-editor-handoff.md). This branch contains an initial domain increment, not a finished graph screen.

## Implemented in this branch

- `domain/prerequisite-policy.ts` introduces typed node/section identities and a shared pure validator for missing, self, optional, boundary, containment, and cycle cases. Candidate order does not affect eligibility. Mandatory content remains eligible under DEC-023.
- `domain/unlock-rules.ts` uses that validator for node and section candidates across units. Saved invalid references remain available to remove. The `misplaced` field remains for caller compatibility, but order no longer marks a candidate invalid.
- `roadmap.store.ts` preserves rules and connections when reordering a node. It no longer sends unlink mutations or announces removed restrictions after a reorder.
- Adjacent domain and store specs were adjusted; new policy specs cover typed ID collisions, nested rule projections, optional content, indirect cycles, and section containment.

## Next implementation steps

1. Connect `prerequisitePolicy` to the requirements picker page, node/unit wizard, graph connect mode, and final save boundary. Show translated rejection reasons. The picker still uses old order-based eligibility and single-click draft edits, so this work is essential before claiming PR 2 is complete.
2. Preserve invalid saved leaves in draft and on save; `draftFromRule` still reports/drops unknown or ineligible leaves. Add batch selection with all-or-nothing validation, active group selection, and the documented three apply modes.
3. Handle explicit cross-unit movement with preflight containment/cycle validation and server-aligned rejection. Reordering within a unit is the only movement changed here. Inspect `swapSiblings`, which still swaps rule choices, before allowing that command in the new editor.
4. Verify backend support for typed rule leaves, operand IDs, deeper groups, XP-only groups, and optimistic conflict handling. Existing frontend DTOs do not establish those wire capabilities; do not flatten complex rules to claim persistence.
5. Reuse the UI kit's `GenericCurriculumGraph` as the foundation and request extensions for nested units, selectable/parallel typed edges, node movement, and node templates. Follow `docs/design/SKILL.md`, accessibility, tokens, and UI-kit ownership. The 2D graph page and exact visual composition are not implemented on this branch.
6. Continue through the test matrix in the full handoff, then run `npm run verify` and the required UI review before a UI PR is marked ready.

The original six-node fixture and sandboxed/CSP HTML reference are embedded in the complete handoff. The historical prototype is demonstration data, never a server contract or a production save implementation.
