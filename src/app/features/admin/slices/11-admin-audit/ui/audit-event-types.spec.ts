import es from '../../../../../../assets/i18n/es.json';
import {
  GROUPED_EVENT_CATEGORIES,
  OTHER_EVENT_KEY,
  auditActorLabelKey,
  auditRoleLabelKey,
  auditSourceLabelKey,
  eventLabelKey,
  eventTone,
  isKnownEventType,
} from './audit-event-types';

/** Text of a dotted i18n key in the real Spanish dictionary, or undefined when it is missing. */
function spanish(key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) => {
    return typeof node === 'object' && node !== null
      ? (node as Record<string, unknown>)[part]
      : undefined;
  }, es);
}

describe('audit event types', () => {
  it('eventLabelKey_knownType_returnsItsKeyAndTone', () => {
    // GIVEN / WHEN / THEN
    expect(spanish(eventLabelKey('PARAMETER_CHANGED'))).toBe('Cambio de parámetro');
    expect(eventTone('ADMIN_REVOKED')).toBe('danger');
    expect(isKnownEventType('PARAMETER_CHANGED')).toBe(true);
  });

  it('eventLabelKey_unknownType_returnsTheOtherKeyWithNeutralTone', () => {
    // GIVEN / WHEN / THEN
    expect(eventLabelKey('SOMETHING_NEW')).toBe(OTHER_EVENT_KEY);
    expect(spanish(OTHER_EVENT_KEY)).toBe('Otro evento');
    expect(eventTone('SOMETHING_NEW')).toBe('neutral');
    expect(isKnownEventType('SOMETHING_NEW')).toBe(false);
  });

  it('eventLabelKey_inheritedObjectName_isTreatedAsUnknown', () => {
    // GIVEN / WHEN / THEN
    expect(eventLabelKey('toString')).toBe(OTHER_EVENT_KEY);
    expect(eventTone('constructor')).toBe('neutral');
  });

  it('groupedCategories_containsExpectedSections', () => {
    // GIVEN / WHEN
    const names = GROUPED_EVENT_CATEGORIES.map(category => spanish(category.nameKey));

    // THEN
    expect(names).toEqual(['Parámetros', 'Seguridad y accesos', 'Credenciales', 'Sistema y DLT']);
  });

  it('groupedCategories_everyOption_hasATranslatedName', () => {
    // GIVEN
    const options = GROUPED_EVENT_CATEGORIES.flatMap(category => category.events);

    // WHEN / THEN
    expect(options.length).toBe(13);
    for (const option of options) {
      expect(option.labelKey).toBe(eventLabelKey(option.value));
      expect(typeof spanish(option.labelKey)).toBe('string');
    }
  });
});

describe('audit role, source and actor labels', () => {
  it('auditRoleLabelKey_personRole_reusesTheNavbarRoleNames', () => {
    // GIVEN / WHEN / THEN
    expect(auditRoleLabelKey('ADMIN')).toBe('navbar.roles.ADMIN');
    expect(spanish(auditRoleLabelKey('PROFESSOR') ?? '')).toBe('Profesor');
  });

  it('auditRoleLabelKey_serviceOrUnknownRole_isServiceOrOther', () => {
    // GIVEN / WHEN / THEN
    expect(spanish(auditRoleLabelKey('MS') ?? '')).toBe('Servicio');
    expect(spanish(auditRoleLabelKey('AUDITOR') ?? '')).toBe('Otro rol');
  });

  it('auditSourceLabelKey_backofficeAndUsersServices_areNamed', () => {
    // GIVEN / WHEN / THEN
    expect(spanish(auditSourceLabelKey('backoffice-service') ?? '')).toBe('Backoffice');
    expect(spanish(auditSourceLabelKey('tema-12-backoffice-service') ?? '')).toBe('Backoffice');
    expect(spanish(auditSourceLabelKey('users-service') ?? '')).toBe('Usuarios');
    expect(spanish(auditSourceLabelKey('chat-service') ?? '')).toBe('Otro servicio');
  });

  it('auditActorLabelKey_systemActor_isSystemAndAccountIsNull', () => {
    // GIVEN / WHEN / THEN
    expect(spanish(auditActorLabelKey('SYSTEM_ALIGN') ?? '')).toBe('Sistema');
    expect(auditActorLabelKey('2f1c8a52-0000-4000-8000-000000000001')).toBeNull();
  });

  it('labelKeys_missingValues_areNull', () => {
    // GIVEN / WHEN / THEN
    expect(auditRoleLabelKey(null)).toBeNull();
    expect(auditRoleLabelKey('  ')).toBeNull();
    expect(auditSourceLabelKey(undefined)).toBeNull();
    expect(auditActorLabelKey('')).toBeNull();
  });
});
