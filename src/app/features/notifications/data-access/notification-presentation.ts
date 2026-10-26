import type { UserNotification } from './models/notification.model';

const ALERT_TYPE = /ALERT|INACTIV|RISK|EXPIR/;
const ALERT_ACTION = /INACTIV|ALERT/;
const GRADE_TYPE = /GRADE|EVALUATION|CALIFIC/;

/**
 * Category the notice should wear on screen.
 * Grades and alerts are both filed as `NOTAS` on the server, so a stored code alone paints
 * them the same. The type, the action and the title tell an alert apart from a grade.
 */
export function presentedCategory(item: UserNotification): string | null {
  const type = (item.notificationType ?? '').toUpperCase();
  const title = (item.title ?? '').toLowerCase();
  if (
    ALERT_ACTION.test((item.actionType ?? '').toUpperCase()) ||
    ALERT_TYPE.test(type) ||
    title.includes('alerta') ||
    title.includes('inactividad')
  ) {
    return 'ALERTS';
  }
  if (GRADE_TYPE.test(type) || title.includes('calificaci')) {
    return 'GRADES';
  }
  const stored = item.category?.trim();
  if (!stored) return null;
  return stored.toUpperCase() === 'NOTAS' ? 'GRADES' : stored;
}
