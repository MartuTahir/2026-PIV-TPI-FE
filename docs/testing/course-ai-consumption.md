# Professor course AI consumption

The IA course entry opens /courses/:cohortId/ai-consumption. Consumption is read-only: one applied UTC period drives estimated USD cost, usage by feature, evolution, spend per student and provider evidence. Invalid draft dates preserve the applied query. Both dates are required together, or both omitted for backend defaults.

This PR deliberately withdraws the earlier USD assignment and top-up functionality from the professor area. The unused USD methods, budget models and top-up store are removed. Administration belongs exclusively to Credits, where drafts are available but real credit submission is disabled pending a published, merged and deployed backend contract. This is a temporary capability loss and is not described as behavior preservation.

Costs and tokens are reported by the backend. No frontend USD/credit conversion is performed; the proposed unit selector was cancelled. Courses provides names; missing use is distinct from zero. Name search, exact decimal sorting and ten-row pagination cover all loaded students. Refresh clamps pages when rows disappear.

Error messages use shared core translations and never raw server detail. Provider evidence uses a visible kit section while [UI-kit #265](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues/265) remains open. The roster fix accepting pending invitations without accounts is preserved.

See [Credits testing](course-ai-credits.md) for query state, refresh policy, integration gate and manual review steps. The PR description contains the current SHA-specific validation record. No custom admin changes, production build or quality-gate bypass are part of this work.
