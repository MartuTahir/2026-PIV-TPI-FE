import type { GenericSelectOption } from '@2026-p4-fe/ui';

type BadgeTone = 'primary' | 'secondary' | 'gold' | 'success' | 'danger' | 'neutral';

/** Spanish label and badge tone of the event types the backoffice audits. */
const EVENT_TYPES: Record<string, { label: string; tone: BadgeTone }> = {
  PARAMETER_CHANGED: { label: 'Cambio de parámetro', tone: 'gold' },
  PARAMETER_CONFIRMED: { label: 'Parámetro confirmado', tone: 'success' },
  ADMIN_ASSIGNED: { label: 'Alta de administrador', tone: 'success' },
  ADMIN_REVOKED: { label: 'Baja de administrador', tone: 'danger' },
  ACCESS_APPROVED: { label: 'Acceso aprobado', tone: 'success' },
  ACCESS_REJECTED: { label: 'Acceso rechazado', tone: 'danger' },
  EMAIL_ENABLED: { label: 'Email habilitado', tone: 'secondary' },
  EMAIL_REMOVED: { label: 'Email quitado', tone: 'danger' },
  CREDENTIAL_CREATED: { label: 'Credencial creada', tone: 'secondary' },
  CREDENTIAL_ENABLED: { label: 'Credencial activada', tone: 'success' },
  CREDENTIAL_DISABLED: { label: 'Credencial desactivada', tone: 'danger' },
  MODELS_DISCOVERED: { label: 'Modelos descubiertos', tone: 'neutral' },
  DLT_REPLAYED: { label: 'Reproceso desde DLT', tone: 'neutral' },
};

/** Readable name of an event type; an unknown type is shown as the backend sent it. */
export function eventLabel(type: string): string {
  return EVENT_TYPES[type]?.label ?? type;
}

export function eventTone(type: string): BadgeTone {
  return EVENT_TYPES[type]?.tone ?? 'neutral';
}

/** Options of the event type filter: "Todos" (no filter) plus every known type. */
export const EVENT_TYPE_OPTIONS: GenericSelectOption[] = [
  { value: '', label: 'Todos' },
  ...Object.entries(EVENT_TYPES).map(([value, { label }]) => ({ value, label })),
];
