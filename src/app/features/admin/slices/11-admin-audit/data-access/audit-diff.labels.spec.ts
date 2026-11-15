import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { I18nPort } from '../../../../../core/i18n';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import {
  auditFieldLabel,
  auditReasonLabel,
  auditValueLabel,
  rawReasonOf,
} from './audit-diff.labels';

describe('audit diff labels', () => {
  let i18n: I18nPort;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    i18n = TestBed.inject(I18nPort);
  });

  it('auditFieldLabel_snakeAndCamelSpelling_resolveTheSameName', () => {
    // GIVEN / WHEN / THEN
    expect(auditFieldLabel(i18n, 'param_key')).toBe('Clave');
    expect(auditFieldLabel(i18n, 'paramKey')).toBe('Clave');
    expect(auditFieldLabel(i18n, 'initial_lives')).toBe('Vidas iniciales');
  });

  it('auditFieldLabel_unknownField_staysAsStored', () => {
    // GIVEN / WHEN / THEN
    expect(auditFieldLabel(i18n, 'something_else')).toBe('something_else');
  });

  it('auditValueLabel_knownCodes_areNamed', () => {
    // GIVEN / WHEN / THEN
    expect(auditValueLabel(i18n, 'owner_microservice', 'T01_USERS', 'T01_USERS')).toBe(
      'Usuarios y Autenticación',
    );
    expect(auditValueLabel(i18n, 'parameter_type', 'SYSTEM', 'SYSTEM')).toBe('Sistema');
    expect(auditValueLabel(i18n, 'value_type', 'STRING', 'STRING')).toBe('Texto libre');
    expect(auditValueLabel(i18n, 'status', 'ACTIVE', 'ACTIVE')).toBe('Activo');
  });

  it('auditValueLabel_unknownCode_staysAsText', () => {
    // GIVEN / WHEN / THEN
    expect(auditValueLabel(i18n, 'status', 'ON_HOLD', 'ON_HOLD')).toBe('ON_HOLD');
    expect(auditValueLabel(i18n, 'owner_microservice', 'T99_X', 'T99_X')).toBe('T99_X');
  });

  it.each(['constructor', 'toString', 'hasOwnProperty', '__proto__'])(
    'prototype property %s is treated as unknown audit data',
    name => {
      expect(auditFieldLabel(i18n, name)).toBe(name);
      expect(auditValueLabel(i18n, name, 'original', 'original')).toBe('original');
      expect(auditValueLabel(i18n, 'status', name, name)).toBe(name);
      expect(auditReasonLabel(i18n, name)).toBe(name);
    },
  );

  it('auditValueLabel_plainValueWithoutField_staysAsText', () => {
    // GIVEN / WHEN / THEN
    expect(auditValueLabel(i18n, null, 5, '5')).toBe('5');
    expect(auditValueLabel(i18n, 'default_value', 5, '5')).toBe('5');
  });

  it('auditValueLabel_validationRules_readAsASentence', () => {
    // GIVEN
    const rules = { max_length: 20, min_length: 5, required_keys: ['a', 'b'], odd_rule: true };

    // WHEN
    const text = auditValueLabel(i18n, 'validation_rules', rules, JSON.stringify(rules));

    // THEN
    expect(text).toBe(
      'Largo máximo: 20 · Largo mínimo: 5 · Claves obligatorias: a, b · odd_rule: true',
    );
  });

  it('auditValueLabel_emptyValidationRules_keepsTheCompactText', () => {
    // GIVEN / WHEN / THEN
    expect(auditValueLabel(i18n, 'validation_rules', {}, '{}')).toBe('{}');
  });

  it('auditReasonLabel_backendReason_isTranslatedAndOthersStay', () => {
    // GIVEN / WHEN / THEN
    expect(auditReasonLabel(i18n, 'Initial dynamic parameter definition creation')).toBe(
      'Alta inicial del parámetro dinámico',
    );
    expect(auditReasonLabel(i18n, 'OVERRIDE_REMOVED')).toBe(
      'Restaurado al valor predeterminado (se quitó el ajuste de la organización)',
    );
    expect(auditReasonLabel(i18n, 'ORGANIZATION_PARAMETER_DELETED')).toBe(
      'Baja del parámetro propio de la organización',
    );
    expect(auditReasonLabel(i18n, 'Initial organization email domain rules')).toBe(
      'Reglas iniciales de dominios de correo de la organización',
    );
    expect(auditReasonLabel(i18n, 'Changed from system setting SYS-06')).toBe(
      'Cambio desde la configuración del sistema SYS-06',
    );
    expect(auditReasonLabel(i18n, 'Ajuste de la cátedra')).toBe('Ajuste de la cátedra');
  });

  it('rawReasonOf_prefersTopLevelReason_andDropsBlankWithoutRevivingPayload', () => {
    // GIVEN / WHEN / THEN
    expect(rawReasonOf({ reason: 'OVERRIDE_REMOVED', payload: { reason: 'OTHER' } })).toBe(
      'OVERRIDE_REMOVED',
    );
    expect(rawReasonOf({ reason: '', payload: { reason: 'OVERRIDE_REMOVED' } })).toBeNull();
    expect(rawReasonOf({ reason: '   ', payload: { reason: 'OVERRIDE_REMOVED' } })).toBeNull();
    expect(rawReasonOf({ reason: null, payload: { reason: 'OVERRIDE_REMOVED' } })).toBe(
      'OVERRIDE_REMOVED',
    );
    expect(rawReasonOf({ reason: null, payload: {} })).toBeNull();
  });
});
