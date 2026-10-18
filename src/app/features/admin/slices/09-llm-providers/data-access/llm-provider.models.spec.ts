import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import {
  functionName,
  hasBaseUrl,
  needsKey,
  ProviderProtocol,
  ProviderUsage,
  toProviderProblem,
  usageLabel,
} from './llm-provider.models';

const field = (key: string, secret: boolean): ProviderProtocol['credentialFields'][number] => ({
  key,
  label: key,
  secret,
  required: true,
  hint: null,
});

describe('llm-provider.models', () => {
  it('toProviderProblem_readsCodeFieldAndUsages', () => {
    const conflict = new HttpErrorResponse({
      status: 409,
      error: {
        error: 'credential_duplicated',
        field: 'baseUrl',
        detail: 'Ya hay un proveedor con esa URL.',
      },
    });
    const inUse = new HttpErrorResponse({
      status: 409,
      error: { error: 'credential_in_use', usages: ['TUTOR · principal · llama', 7] },
    });

    expect(toProviderProblem(conflict)).toEqual({
      status: 409,
      error: 'credential_duplicated',
      detail: 'Ya hay un proveedor con esa URL.',
      field: 'baseUrl',
      usages: [],
    });
    expect(toProviderProblem(inUse).usages).toEqual(['TUTOR · principal · llama']);
  });

  it('toProviderProblem_toleratesGatewayErrorsAndNonHttpFailures', () => {
    expect(
      toProviderProblem(new HttpErrorResponse({ status: 504, error: 'timeout' })).error,
    ).toBeNull();
    expect(toProviderProblem(new Error('boom')).status).toBe(0);
  });

  it('protocolHelpers_workForEveryAdapter', () => {
    const openAi: ProviderProtocol = {
      key: 'openai-compatible',
      displayName: 'OpenAI compatible',
      credentialFields: [field('baseUrl', false), field('apiKey', true)],
    };
    const onnx: ProviderProtocol = {
      key: 'onnx-local',
      displayName: 'Local ONNX',
      credentialFields: [],
    };

    expect(needsKey(openAi)).toBe(true);
    expect(hasBaseUrl(openAi)).toBe(true);
    expect(needsKey(onnx)).toBe(false);
    expect(hasBaseUrl(onnx)).toBe(false);
  });

  it('usageLabel_translatesFunctionAndRole', () => {
    const texts: Record<string, string> = {
      'admin.llm.functions.TUTOR.name': 'Tutor',
      'admin.llm.functions.EVALUATOR.name': 'Evaluador',
      'admin.llm.functions.principal': 'Principal',
      'admin.llm.functions.backup': 'Respaldo {{ n }}',
      'admin.llm.functions.candidateRole': 'candidato',
    };
    const i18n = {
      t: (key: string, params?: Record<string, string | number>): string =>
        (texts[key] ?? key).replace('{{ n }}', String(params?.['n'] ?? '')),
    };
    const usage = (fn: string, role: string): ProviderUsage => ({
      function: fn,
      role,
      deploymentId: 'd',
      modelId: 'm',
      courseCohortId: null,
    });

    expect(usageLabel(usage('TUTOR', 'principal'), i18n)).toBe('Tutor · Principal');
    expect(usageLabel(usage('TUTOR', 'respaldo 2'), i18n)).toBe('Tutor · Respaldo 2');
    expect(usageLabel(usage('EVALUATOR', 'candidato'), i18n)).toBe('Evaluador · candidato');
    expect(usageLabel(usage('SUMMARY', 'otro'), i18n)).toBe('SUMMARY · otro');
    expect(functionName('MODERATOR', i18n)).toBe('MODERATOR');
  });
});
