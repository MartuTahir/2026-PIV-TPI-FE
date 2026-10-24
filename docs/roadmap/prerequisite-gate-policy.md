# Roadmap prerequisite and completion policy

The roadmap backend owns node access. Its [PR #324](https://github.com/2026-P4-BE/tpi-roadmap/pull/324) implements [DEC-023](https://github.com/BenjaminPolzoni/tpi-g10-cerebro/pull/3): a node opens when its explicit prerequisite rule is satisfied and the Gate's independent checks allow it. The `mandatory` flag adds no implicit prerequisite. Reading a content node can satisfy an explicit `CONTENT` prerequisite; passing a challenge can satisfy an explicit challenge prerequisite.

Mandatory nodes are still required to complete a unit. Unread mandatory content does not, by itself, block an unrelated challenge attempt. The backend retains `content_not_read` in the wire contract for compatibility, but no longer emits it merely because mandatory content remains unread. The frontend keeps recognizing that reason in older responses.

The student's fog represents access to a node, not whether its challenge can be attempted right now. A tower blocked only by `no_lives` stays visible when its prerequisites are met, so the student can inspect it and reach nearby content. A pending prerequisite still keeps its node under fog, even if an attempt-only reason is also reported.

## Verification scenarios

1. Leave mandatory content unread and open an unrelated challenge whose explicit prerequisites are met. The attempt is available; the unit remains incomplete until the required content is read.
2. Make content an explicit prerequisite of a challenge. The challenge remains locked until that content is read.
3. With zero lives, a tower with satisfied prerequisites stays visible, but its challenge attempt remains blocked by the Gate.
4. With zero lives and a pending prerequisite, the tower remains under fog until the prerequisite is met.
