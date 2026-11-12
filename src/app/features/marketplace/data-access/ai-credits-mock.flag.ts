import { InjectionToken } from '@angular/core';

import { environment } from '../../../../environments/environment';
import { BaseTemplate } from './catalog-manage.models';

/**
 * Whether the publish form offers a mock AI credits template while tpi-market keeps
 * `market.ai-credits.enabled` off and does not list the real one. It reads
 * `environment.aiCreditsMockEnabled`; a spec provides its own value.
 */
export const AI_CREDITS_MOCK_ENABLED = new InjectionToken<boolean>('AI_CREDITS_MOCK_ENABLED', {
  providedIn: 'root',
  factory: (): boolean => environment.aiCreditsMockEnabled,
});

/** Copy of `tpl-ai-credits` as tpi-market seeds it (`V36__ai_credits.sql`). */
export const AI_CREDITS_MOCK_TEMPLATE: BaseTemplate = {
  templateId: 'tpl-ai-credits',
  itemType: 'AI_CREDITS',
  // i18n-exempt: template data as tpi-market sends it, not copy of this app
  name: 'Paquete de Créditos de IA',
  description:
    // i18n-exempt: template data as tpi-market sends it, not copy of this app
    'Otorga créditos de IA para realizar consultas a los tutores inteligentes de la plataforma.',
  icon: 'brain',
  defaultCoinPrice: 250,
  parameters: [],
  defaultConfiguration: { creditsQuantity: 50 },
};

/**
 * Adds the mock AI credits template when the mock is on and tpi-market listed none.
 * @param templates the templates tpi-market answered
 * @param mockEnabled value of `AI_CREDITS_MOCK_ENABLED`
 * @returns the same list, or the list plus `AI_CREDITS_MOCK_TEMPLATE`
 */
export function withAiCreditsMock(templates: BaseTemplate[], mockEnabled: boolean): BaseTemplate[] {
  return !mockEnabled || templates.some(template => template.itemType === 'AI_CREDITS')
    ? templates
    : [...templates, AI_CREDITS_MOCK_TEMPLATE];
}
