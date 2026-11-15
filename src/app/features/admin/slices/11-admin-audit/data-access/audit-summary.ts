import { GenericIconName } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../core/i18n';
import { AuditEntry } from './admin-audit.models';
import { auditValueLabel } from './audit-diff.labels';
import { changeSummary, hasChange, isPlainObject } from './audit-diff.view';
import { isUuid } from './audit-entry.view';
import { auditActorLabelKey } from './audit-event-types';

const PREFIX = 'admin.backoffice.audit.diff.summary';
const EVENTS: ReadonlyMap<string, { key: string; icon: GenericIconName }> = new Map([
  ['LLM_MODEL_CREATED', { key: 'modelCreated', icon: 'plus' }],
  ['LLM_MODEL_ACTIVATED', { key: 'modelActivated', icon: 'edit' }],
  ['LLM_MODEL_DELETED', { key: 'modelDeleted', icon: 'trash' }],
  ['LLM_CREDENTIAL_CREATED', { key: 'credentialCreated', icon: 'plus' }],
  ['LLM_CREDENTIAL_DELETED', { key: 'credentialDeleted', icon: 'trash' }],
  ['ALERT_THRESHOLD_CREATED', { key: 'thresholdCreated', icon: 'plus' }],
  ['ALERT_THRESHOLD_UPDATED', { key: 'thresholdUpdated', icon: 'edit' }],
  ['ALERT_THRESHOLD_DELETED', { key: 'thresholdDeleted', icon: 'trash' }],
  ['ALERT_RESOLVED', { key: 'alertResolved', icon: 'bell' }],
  ['ALERT_DELETED', { key: 'alertDeleted', icon: 'trash' }],
  ['MANUAL_ALERT_CREATED', { key: 'manualAlertCreated', icon: 'bell' }],
  ['MANUAL_ALERT_DELETED', { key: 'manualAlertDeleted', icon: 'trash' }],
  ['REPORT_EXPORTED', { key: 'reportExported', icon: 'arrow-down' }],
  ['GIT_INTEGRATION_CHANGED', { key: 'gitIntegrationChanged', icon: 'github' }],
  ['PARAMETER_DEFINITION_CREATED', { key: 'created', icon: 'plus' }],
  ['PARAMETER_CHANGED', { key: 'changed', icon: 'edit' }],
  ['PARAMETER_DELETED', { key: 'parameterDeleted', icon: 'trash' }],
  ['SYSTEM_SETTING_CHANGED', { key: 'settingChanged', icon: 'edit' }],
]);

/** Historic labels win over present-day names; identifiers never become sentence subjects. */
function readableName(entry: AuditEntry, heading: string): string {
  const snapshots = [entry.newValue, entry.oldValue].filter(isPlainObject);
  const storedNames = snapshots.flatMap(value => [
    value['model_name'],
    value['display_name'],
    value['title'],
    value['indicator'],
    value['export_type'],
    value['organization'],
  ]);
  return (
    [entry.summaryLabel, ...storedNames, entry.entityKey, heading]
      .find(
        (value): value is string => typeof value === 'string' && !!value.trim() && !isUuid(value),
      )
      ?.trim() ?? ''
  );
}

/** One localized sentence per Backoffice event, using names recorded at the time. */
export function auditSummary(i18n: I18nPort, entry: AuditEntry, heading = '', actor = ''): string {
  const systemKey = auditActorLabelKey(entry.actorId, entry.actorKind);
  const historicName = entry.actorName?.trim() ?? '';
  const actorName = systemKey
    ? i18n.t(systemKey)
    : historicName.length > 0
      ? historicName
      : actor.trim();
  const displayedActor = isUuid(actorName) ? '' : actorName;
  const rawName = readableName(entry, heading);
  const nameField = entry.eventType.startsWith('ALERT_')
    ? 'indicator'
    : entry.eventType === 'REPORT_EXPORTED'
      ? 'export_type'
      : null;
  const name = auditValueLabel(i18n, nameField, rawName, rawName) || i18n.t(PREFIX + '.unnamed');
  let sentence = EVENTS.get(entry.eventType)?.key ?? 'generic';
  const params: Record<string, string> = { actor: displayedActor, name };
  if (entry.eventType === 'PARAMETER_CHANGED' && hasChange(entry)) {
    const values = changeSummary(entry);
    if (values?.before != null && values.after != null) {
      sentence = 'changedValue';
      params['before'] = values.before;
      params['after'] = values.after;
    }
  }
  if (entry.eventType === 'REPORT_EXPORTED' && isPlainObject(entry.newValue)) {
    const format = entry.newValue['format'];
    if (typeof format === 'string' && format.trim() && !isUuid(format)) {
      sentence = 'reportExportedFormat';
      params['format'] = auditValueLabel(i18n, 'format', format, format);
    }
  }
  return i18n.t(PREFIX + '.' + sentence + (displayedActor ? '' : 'NoActor'), params);
}

/** Closest existing kit glyphs for report downloads and Git integrations are arrow-down and github. */
export function auditSummaryIcon(eventType: string): GenericIconName {
  return EVENTS.get(eventType)?.icon ?? 'edit';
}
