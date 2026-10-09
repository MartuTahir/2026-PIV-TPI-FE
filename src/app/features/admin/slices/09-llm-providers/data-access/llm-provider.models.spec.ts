import { describe, expect, it } from 'vitest';

import {
  DEFAULT_MASKED_SECRET,
  toDiscoveredModel,
  toProviderCredentialSummary,
  toProviderSummary,
  toTestModelResponse,
} from './llm-provider.models';

describe('llm-provider.models mappers', () => {
  describe('toProviderSummary', () => {
    it('prefers providerKey and displayName from the backend contract', () => {
      const summary = toProviderSummary({
        providerKey: 'openai',
        key: 'legacy-openai',
        displayName: 'OpenAI',
        name: 'Legacy OpenAI',
        description: 'GPT family',
        status: 'ACTIVE',
      });

      expect(summary).toEqual({
        key: 'openai',
        name: 'OpenAI',
        description: 'GPT family',
        providerKey: 'openai',
        displayName: 'OpenAI',
        status: 'ACTIVE',
      });
    });

    it('falls back to the legacy key and name fields', () => {
      const summary = toProviderSummary({ key: 'mistral', name: 'Mistral AI' });

      expect(summary.key).toBe('mistral');
      expect(summary.providerKey).toBe('mistral');
      expect(summary.name).toBe('Mistral AI');
      expect(summary.displayName).toBe('Mistral AI');
    });

    it('uses the key as name and defaults status to ACTIVE when the backend omits them', () => {
      const summary = toProviderSummary({ providerKey: 'google' });

      expect(summary.name).toBe('google');
      expect(summary.status).toBe('ACTIVE');
      expect(summary.description).toBe('');
    });

    it('uses the status as description when no description is sent', () => {
      const summary = toProviderSummary({ providerKey: 'anthropic', status: 'DEPRECATED' });

      expect(summary.description).toBe('DEPRECATED');
      expect(summary.status).toBe('DEPRECATED');
    });

    it('returns empty identifiers for an empty payload instead of throwing', () => {
      const summary = toProviderSummary({});

      expect(summary.key).toBe('');
      expect(summary.name).toBe('');
    });
  });

  describe('toProviderCredentialSummary', () => {
    it('maps the backend credentialId to both id and credentialId', () => {
      const summary = toProviderCredentialSummary({
        credentialId: 'cred-42',
        providerKey: 'openai',
        displayName: 'OpenAI Prod',
        status: 'ACTIVE',
      });

      expect(summary.id).toBe('cred-42');
      expect(summary.credentialId).toBe('cred-42');
    });

    it('prefers id over credentialId when both are present', () => {
      const summary = toProviderCredentialSummary({ id: 'cred-a', credentialId: 'cred-b' });

      expect(summary.id).toBe('cred-a');
    });

    it('derives active from status when the active flag is absent', () => {
      expect(toProviderCredentialSummary({ id: 'c1', status: 'ACTIVE' }).active).toBe(true);
      expect(toProviderCredentialSummary({ id: 'c2', status: 'DISABLED' }).active).toBe(false);
      expect(toProviderCredentialSummary({ id: 'c3' }).active).toBe(false);
    });

    it('gives the explicit active flag precedence over status', () => {
      const summary = toProviderCredentialSummary({ id: 'c1', active: false, status: 'ACTIVE' });

      expect(summary.active).toBe(false);
      expect(summary.status).toBe('ACTIVE');
    });

    it('derives status from the active flag when the backend omits it', () => {
      expect(toProviderCredentialSummary({ id: 'c1', active: true }).status).toBe('ACTIVE');
      expect(toProviderCredentialSummary({ id: 'c2', active: false }).status).toBe('DISABLED');
    });

    it('keeps the mask sent by the backend', () => {
      const summary = toProviderCredentialSummary({ id: 'c1', maskedSecret: 'sk-••••1234' });

      expect(summary.maskedSecret).toBe('sk-••••1234');
    });

    it('defaults updatedAt to createdAt when the credential was never updated', () => {
      const summary = toProviderCredentialSummary({
        id: 'c1',
        createdAt: '2026-09-20T10:00:00Z',
      });

      expect(summary.updatedAt).toBe('2026-09-20T10:00:00Z');
    });

    it('keeps updatedAt when the backend sends it', () => {
      const summary = toProviderCredentialSummary({
        id: 'c1',
        createdAt: '2026-09-20T10:00:00Z',
        updatedAt: '2026-09-25T08:00:00Z',
      });

      expect(summary.updatedAt).toBe('2026-09-25T08:00:00Z');
    });

    it('fills missing text fields with empty strings and the default mask', () => {
      const summary = toProviderCredentialSummary({});

      expect(summary.id).toBe('');
      expect(summary.providerKey).toBe('');
      expect(summary.displayName).toBe('');
      expect(summary.maskedSecret).toBe(DEFAULT_MASKED_SECRET);
    });
  });

  describe('toDiscoveredModel', () => {
    it('prefers displayName over name', () => {
      const model = toDiscoveredModel({
        modelId: 'claude-sonnet',
        displayName: 'Claude Sonnet',
        name: 'claude sonnet legacy',
        contextWindow: 200000,
        maxOutputTokens: 8192,
        description: 'Balanced model',
      });

      expect(model).toEqual({
        modelId: 'claude-sonnet',
        displayName: 'Claude Sonnet',
        name: 'Claude Sonnet',
        contextWindow: 200000,
        maxOutputTokens: 8192,
        description: 'Balanced model',
      });
    });

    it('falls back to name and then to modelId for the display name', () => {
      expect(toDiscoveredModel({ modelId: 'gpt-4o', name: 'GPT-4o' }).displayName).toBe('GPT-4o');
      expect(toDiscoveredModel({ modelId: 'gpt-4o' }).displayName).toBe('gpt-4o');
    });

    it('leaves optional limits undefined when the provider does not report them', () => {
      const model = toDiscoveredModel({ modelId: 'gemini-pro' });

      expect(model.contextWindow).toBeUndefined();
      expect(model.maxOutputTokens).toBeUndefined();
    });
  });

  describe('toTestModelResponse', () => {
    it('maps a successful test without an error message', () => {
      const response = toTestModelResponse({
        modelId: 'gpt-4o',
        success: true,
        latencyMs: 65,
        message: 'Connected',
      });

      expect(response).toEqual({
        modelId: 'gpt-4o',
        status: 'OK',
        success: true,
        latencyMs: 65,
        errorMessage: undefined,
        message: 'Connected',
      });
    });

    it('treats status OK as success when the success flag is absent', () => {
      const response = toTestModelResponse({ modelId: 'gpt-4o', status: 'OK', latencyMs: 40 });

      expect(response.success).toBe(true);
      expect(response.status).toBe('OK');
    });

    it('gives the success flag precedence over status', () => {
      const response = toTestModelResponse({ modelId: 'gpt-4o', status: 'OK', success: false });

      expect(response.success).toBe(false);
      expect(response.status).toBe('ERROR');
    });

    it('prefers errorMessage over message on a failed test', () => {
      const response = toTestModelResponse({
        modelId: 'gpt-4o',
        success: false,
        errorMessage: 'Invalid API key',
        message: 'Unauthorized',
      });

      expect(response.errorMessage).toBe('Invalid API key');
    });

    it('falls back to message and then to a generic Spanish error on a failed test', () => {
      expect(toTestModelResponse({ success: false, message: 'Timeout' }).errorMessage).toBe(
        'Timeout',
      );
      expect(toTestModelResponse({ status: 'ERROR' }).errorMessage).toBe('Error de conectividad');
    });

    it('defaults latency to zero and modelId to an empty string', () => {
      const response = toTestModelResponse({ status: 'ERROR' });

      expect(response.latencyMs).toBe(0);
      expect(response.modelId).toBe('');
    });
  });
});
