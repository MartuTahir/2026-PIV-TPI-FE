import { signal } from '@angular/core';
import type { Provider } from '@angular/core';

import { AuthService } from '../../../../core/auth/auth.service';

/** Test helper: provides a session with the given role instead of the real `AuthService`. */
export function provideSessionRole(role: 'student' | 'teacher' | 'admin'): Provider {
  // The roadmap store reads the signed-in id for the student progress; a role is enough here.
  return { provide: AuthService, useValue: { roles: signal(role), currentUser: signal(null) } };
}
