import { I18nPort } from '../../../../../core/i18n';
import { personLabel } from './audit-entry.view';
import { UserAuditEntry } from './users-audit.models';
import { userAuditSubject } from './users-audit.view';

/** i18n prefix of the users and access texts. */
const USERS_KEYS = 'admin.backoffice.audit.users';

/** Names read so far and whether more are on their way. */
export interface UserAuditNaming {
  names: ReadonlyMap<string, string>;
  resolving: boolean;
}

/** The kind of record by its name ("Cuenta", "Lista blanca"); an unknown kind as it came. */
export function userAuditKindLabel(i18n: I18nPort, kind: string): string {
  const key = `${USERS_KEYS}.kinds.${kind}`;
  return i18n.has(key) ? i18n.t(key) : kind;
}

/** The record an entry is about; a settings row, which has no name, by its kind. */
export function userAuditSubjectLabel(i18n: I18nPort, entry: UserAuditEntry): string {
  return userAuditSubject(entry) || userAuditKindLabel(i18n, entry.entityType);
}

/**
 * Who wrote the state: the person by name (never the account id), else the service by its id,
 * else that no author was recorded.
 *
 * @param i18n translations
 * @param entry audit entry
 * @param naming names read so far
 */
export function userAuditActorLabel(
  i18n: I18nPort,
  entry: UserAuditEntry,
  naming: UserAuditNaming,
): string {
  if (entry.actorUser) {
    return personLabel(entry.actorUser, naming.names, {
      unnamed: i18n.t('admin.backoffice.audit.table.unnamedPerson'),
      resolving: naming.resolving,
    });
  }
  return entry.actorService ?? i18n.t(`${USERS_KEYS}.actor.noActor`);
}
