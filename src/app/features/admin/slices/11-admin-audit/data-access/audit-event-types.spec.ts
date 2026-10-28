import en from '../../../../../../assets/i18n/en.json';
import es from '../../../../../../assets/i18n/es.json';
import {
  GROUPED_EVENT_CATEGORIES,
  auditActorLabelKey,
  auditSourceLabelKey,
  eventLabelKey,
  eventTone,
  serviceRoleLabelKey,
} from './audit-event-types';

/** Text of a dotted i18n key in a real dictionary, or undefined when it is missing. */
function textOf(key: string | null, dictionary: object = es): unknown {
  return (key ?? '').split('.').reduce<unknown>((node, part) => {
    return typeof node === 'object' && node !== null
      ? (node as Record<string, unknown>)[part]
      : undefined;
  }, dictionary);
}

describe('audit event types', () => {
  it('eventLabelKey_knownType_returnsItsKeyAndTone', () => {
    // GIVEN / WHEN / THEN
    expect(textOf(eventLabelKey('PARAMETER_CHANGED'))).toBe('Actualización de parámetro');
    expect(eventTone('ADMIN_REVOKED')).toBe('danger');
  });

  it('eventLabelKey_unknownType_returnsNullWithNeutralTone', () => {
    // GIVEN / WHEN / THEN
    expect(eventLabelKey('SOMETHING_NEW')).toBeNull();
    expect(eventTone('SOMETHING_NEW')).toBe('neutral');
  });

  it('eventLabelKey_inheritedObjectName_isTreatedAsUnknown', () => {
    // GIVEN / WHEN / THEN
    expect(eventLabelKey('toString')).toBeNull();
    expect(eventTone('constructor')).toBe('neutral');
  });

  it('groupedCategories_offersOnlyTheEventsTheBackofficeAuditEmits', () => {
    // GIVEN GET /backoffice/audit answers only parameter changes and definition creations: any
    // other type alone returns an empty page (AuditHistoryFilter.canMatch), so offering it would
    // read as "nothing happened" when the event is simply not recorded

    // WHEN
    const names = GROUPED_EVENT_CATEGORIES.map(category => textOf(category.nameKey));
    const types = GROUPED_EVENT_CATEGORIES.flatMap(category => category.events.map(e => e.value));

    // THEN
    expect(names).toEqual(['Parámetros']);
    expect(types).toEqual(['PARAMETER_CHANGED', 'PARAMETER_DEFINITION_CREATED']);
  });

  it('groupedCategories_everyOption_hasANameInBothLanguages', () => {
    // GIVEN
    const options = GROUPED_EVENT_CATEGORIES.flatMap(category => category.events);

    // WHEN / THEN
    expect(options.length).toBe(2);
    for (const option of options) {
      expect(option.labelKey).toBe(eventLabelKey(option.value) ?? '');
      expect(typeof textOf(option.labelKey, es)).toBe('string');
      expect(typeof textOf(option.labelKey, en)).toBe('string');
    }
  });
});

describe('audit role, source and actor labels', () => {
  it('serviceRoleLabelKey_serviceRole_isNamedService', () => {
    // GIVEN / WHEN / THEN
    expect(textOf(serviceRoleLabelKey('MS'))).toBe('Servicio');
    expect(textOf(serviceRoleLabelKey(' MS '), en)).toBe('Service');
  });

  it('serviceRoleLabelKey_personOrMissingRole_isNull', () => {
    // GIVEN / WHEN / THEN: a person's role is named by RoleLabelPipe, not here
    expect(serviceRoleLabelKey('ADMIN')).toBeNull();
    expect(serviceRoleLabelKey(null)).toBeNull();
    expect(serviceRoleLabelKey('  ')).toBeNull();
  });

  it('auditSourceLabelKey_backofficeAndUsersServices_areNamed', () => {
    // GIVEN / WHEN / THEN
    expect(textOf(auditSourceLabelKey('backoffice-service'))).toBe('Backoffice');
    expect(textOf(auditSourceLabelKey('tema-12-backoffice-service'))).toBe('Backoffice');
    expect(textOf(auditSourceLabelKey('users-service'))).toBe('Usuarios');
  });

  it('auditSourceLabelKey_unknownOrMissingSource_isNull', () => {
    // GIVEN / WHEN / THEN: the screen then shows the source as it came
    expect(auditSourceLabelKey('chat-service')).toBeNull();
    expect(auditSourceLabelKey('hasOwnProperty')).toBeNull();
    expect(auditSourceLabelKey(undefined)).toBeNull();
  });

  it('auditActorLabelKey_systemActor_isSystemAndAccountIsNull', () => {
    // GIVEN / WHEN / THEN
    expect(textOf(auditActorLabelKey('SYSTEM_ALIGN'))).toBe('Sistema');
    expect(textOf(auditActorLabelKey('SYSTEM'), en)).toBe('System');
    expect(auditActorLabelKey('2f1c8a52-0000-4000-8000-000000000001')).toBeNull();
    expect(auditActorLabelKey('SYSTEMATIC_USER')).toBeNull();
    expect(auditActorLabelKey('')).toBeNull();
  });
});
