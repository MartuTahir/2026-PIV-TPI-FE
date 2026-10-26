import { signal } from '@angular/core';
import type { Provider } from '@angular/core';

import { AuthService } from '../../../../core/auth/auth.service';

/** Test helper: provides a session with the given role instead of the real `AuthService`. */
export function provideSessionRole(role: 'student' | 'teacher' | 'admin'): Provider {
  // `currentUser` is read by the roadmap store to resolve the student id; no user in these specs.
  return { provide: AuthService, useValue: { roles: signal(role), currentUser: signal(null) } };
}
