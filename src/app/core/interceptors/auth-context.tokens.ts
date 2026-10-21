import { HttpContextToken } from '@angular/common/http';

/** Keeps expected anonymous-session checks from triggering global auth handling. */
export const SILENT_AUTH_CHECK = new HttpContextToken<boolean>(() => false);

/** Lets a screen handle an optional lookup failure inline without a global toast. */
export const SKIP_ERROR_TOAST = new HttpContextToken<boolean>(() => false);
