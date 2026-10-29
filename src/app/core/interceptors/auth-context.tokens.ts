import { HttpContextToken } from '@angular/common/http';

import { SKIP_ERROR_TOAST } from '../http/http-context-tokens';

/** Keeps expected anonymous-session checks from triggering global auth handling. */
export const SILENT_AUTH_CHECK = new HttpContextToken<boolean>(() => false);

/** Compatibility re-export for auth services; the shared token has one source of truth. */
export { SKIP_ERROR_TOAST };
