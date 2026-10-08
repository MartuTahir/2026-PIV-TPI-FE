import { EVENT_TYPE_OPTIONS, eventLabel, eventTone } from './audit-event-types';

describe('audit event types', () => {
  it('eventLabel_knownType_returnsTheSpanishName', () => {
    expect(eventLabel('PARAMETER_CHANGED')).toBe('Cambio de parámetro');
    expect(eventTone('ADMIN_REVOKED')).toBe('danger');
  });

  it('eventLabel_unknownType_keepsTheRawValueWithNeutralTone', () => {
    expect(eventLabel('SOMETHING_NEW')).toBe('SOMETHING_NEW');
    expect(eventTone('SOMETHING_NEW')).toBe('neutral');
  });

  it('options_startWithTheNoFilterChoice', () => {
    expect(EVENT_TYPE_OPTIONS[0]).toEqual({ value: '', label: 'Todos' });
  });
});
