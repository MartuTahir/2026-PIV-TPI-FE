import { BackendItemMovement } from '../../accounting/data-access/accounting-http/backend-accounting.dto';

/** Net charges Accounting actually recorded for this attempt, accounting for returned charges. */
export function consumedItemsFromLedger(
  movements: readonly BackendItemMovement[],
  attemptId: string,
): BackendItemMovement[] {
  const balances = new Map<string, { count: number; movement: BackendItemMovement }>();
  for (const movement of movements) {
    if (movement.challengeId !== attemptId) continue;
    const type = movement.movementType;
    const spent =
      type === 'RECTIFICATION_SPENT' || (type === 'RESOLVED' && movement.chargeSpent !== false);
    const restored = type === 'CHARGE_RESTORED' || type === 'RECTIFICATION_RESTORED';
    if (!spent && !restored) continue;
    const current = balances.get(movement.itemInstanceId);
    balances.set(movement.itemInstanceId, {
      count: (current?.count ?? 0) + (spent ? 1 : -1),
      movement: spent ? movement : (current?.movement ?? movement),
    });
  }
  return [...balances.values()].filter(item => item.count > 0).map(item => item.movement);
}
