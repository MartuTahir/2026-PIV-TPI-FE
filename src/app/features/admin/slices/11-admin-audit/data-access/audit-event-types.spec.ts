import { describe, expect, it } from 'vitest';

import pt from '../../../../../../assets/i18n/pt.json';
import en from '../../../../../../assets/i18n/en.json';
import es from '../../../../../../assets/i18n/es.json';
import {
  ENTITY_TYPES,
  GROUPED_EVENT_CATEGORIES,
  entityTypeLabelKey,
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
  it.each([
    ['COURSE_COHORT_ACTIVATED', 'success'],
    ['COURSE_COHORT_ARCHIVED', 'neutral'],
    ['PROFESSOR_ASSIGNED', 'success'],
    ['PROFESSOR_UNASSIGNED', 'danger'],
    ['COURSE_COHORT_AI_TOGGLED', 'gold'],
  ])('courseEvent_%s_hasItsLabelToneAndGroup', (type, tone) => {
    expect(eventLabelKey(type)).not.toBeNull();
    expect(eventTone(type)).toBe(tone);
    expect(
      GROUPED_EVENT_CATEGORIES.find(g => g.groupKey === 'courses')?.events.map(e => e.value),
    ).toContain(type);
  });
  it('courseSourceAndNoAuthor_haveDistinctLabelsInEveryLanguage', () => {
    for (const [dictionary, noAuthor] of [
      [es, 'Sin autor informado'],
      [en, 'No author reported'],
      [pt, 'Autor não informado'],
    ] as const) {
      expect(textOf(auditActorLabelKey(null, 'SYSTEM'), dictionary)).toBe(noAuthor);
      expect(typeof textOf(auditSourceLabelKey('course-service'), dictionary)).toBe('string');
    }
    expect(textOf(auditSourceLabelKey('course-service'))).toBe('Cursos');
    expect(auditActorLabelKey('SYSTEM', 'SYSTEM')).toBe('admin.backoffice.audit.actor.system');
    expect(auditActorLabelKey(null, 'USER')).toBeNull();
  });
  it('eventLabelKey_knownType_returnsItsKeyAndTone', () => {
    // GIVEN / WHEN / THEN
    expect(textOf(eventLabelKey('PARAMETER_CHANGED'))).toBe('Actualización de parámetro');
    expect(eventTone('PARAMETER_DELETED')).toBe('danger');
  });

  it('eventLabelKey_unknownType_returnsNullWithNeutralTone', () => {
    // GIVEN / WHEN / THEN
    expect(eventLabelKey('SOMETHING_NEW') ?? 'SOMETHING_NEW').toBe('SOMETHING_NEW');
    expect(eventTone('SOMETHING_NEW')).toBe('neutral');
  });

  it('eventLabelKey_inheritedObjectName_isTreatedAsUnknown', () => {
    // GIVEN / WHEN / THEN
    expect(eventLabelKey('toString')).toBeNull();
    expect(eventTone('constructor')).toBe('neutral');
  });

  it('groupedCategories_offersOnlyTheEventsTheBackofficeAuditEmits', () => {
    // GIVEN the event types served after phase 1.

    // WHEN
    const names = GROUPED_EVENT_CATEGORIES.map(category => textOf(category.nameKey));
    const types = GROUPED_EVENT_CATEGORIES.flatMap(category => category.events.map(e => e.value));

    // THEN
    expect(names).toEqual(['Parámetros', 'Sistema', 'Cursos']);
    expect(
      GROUPED_EVENT_CATEGORIES.map(group => ({
        group: group.groupKey,
        types: group.events.map(event => event.value),
      })),
    ).toEqual([
      {
        group: 'parameters',
        types: ['PARAMETER_CHANGED', 'PARAMETER_DEFINITION_CREATED', 'PARAMETER_DELETED'],
      },
      { group: 'system', types: ['SYSTEM_SETTING_CHANGED'] },
      {
        group: 'courses',
        types: [
          'COURSE_COHORT_ACTIVATED',
          'COURSE_COHORT_ARCHIVED',
          'PROFESSOR_ASSIGNED',
          'PROFESSOR_UNASSIGNED',
          'COURSE_COHORT_AI_TOGGLED',
        ],
      },
    ]);
    expect(types).toEqual([
      'PARAMETER_CHANGED',
      'PARAMETER_DEFINITION_CREATED',
      'PARAMETER_DELETED',
      'SYSTEM_SETTING_CHANGED',
      'COURSE_COHORT_ACTIVATED',
      'COURSE_COHORT_ARCHIVED',
      'PROFESSOR_ASSIGNED',
      'PROFESSOR_UNASSIGNED',
      'COURSE_COHORT_AI_TOGGLED',
    ]);
  });

  it('groupedCategories_everyOption_hasANameInAllLanguages', () => {
    // GIVEN
    const options = GROUPED_EVENT_CATEGORIES.flatMap(category => category.events);

    // WHEN / THEN
    expect(options.length).toBe(9);
    for (const option of options) {
      expect(option.labelKey).toBe(eventLabelKey(option.value) ?? '');
      expect(typeof textOf(option.labelKey, es)).toBe('string');
      expect(typeof textOf(option.labelKey, en)).toBe('string');
      expect(typeof textOf(option.labelKey, pt)).toBe('string');
    }
  });
  it('entityTypes_namesEveryServedResourceInAllLanguages', () => {
    expect(ENTITY_TYPES.map(option => option.value)).toEqual([
      'GLOBAL_PARAMETER',
      'PARAMETER_DEFINITION',
      'SYSTEM_SETTING',
      'COURSE_COHORT',
    ]);
    for (const option of ENTITY_TYPES) {
      expect(entityTypeLabelKey(option.value)).toBe(option.labelKey);
      for (const dictionary of [es, en, pt]) {
        expect(typeof textOf(option.labelKey, dictionary)).toBe('string');
      }
    }
    expect(entityTypeLabelKey('UNKNOWN_RESOURCE') ?? 'UNKNOWN_RESOURCE').toBe('UNKNOWN_RESOURCE');
    expect(entityTypeLabelKey('toString')).toBeNull();
  });

  it('eventLabelKey_deadTypes_fallBackToTheirRawCode', () => {
    const deadTypes = [
      'PARAMETER_CONFIRMED',
      'ADMIN_ASSIGNED',
      'ADMIN_REVOKED',
      'ACCESS_APPROVED',
      'ACCESS_REJECTED',
      'EMAIL_ENABLED',
      'EMAIL_REMOVED',
      'CREDENTIAL_CREATED',
      'CREDENTIAL_ENABLED',
      'CREDENTIAL_DISABLED',
      'MODELS_DISCOVERED',
      'DLT_REPLAYED',
    ];
    for (const type of deadTypes) {
      expect(eventLabelKey(type) ?? type).toBe(type);
      expect(eventTone(type)).toBe('neutral');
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
