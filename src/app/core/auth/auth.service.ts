import { Injectable, signal, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap, map, catchError, of } from 'rxjs';
import { HttpGenericService } from '../http';
import { CohortMembershipService } from '../cohort-access/cohort-membership.service';
import { User, LoginCredentials } from '../../features/auth/data-access/auth.models';

/**
 * Service to manage authentication state and operations.
 *
 * NOTE: The real Auth microservice (Tema 01 - Identidad y Usuarios) does not
 * exist yet. These calls go through `proxy.conf.json` (`/api/v1/auth`) to a
 * local dummy mock server (see `mock-server/`, seeded from `db.json`) so the
 * full login flow can be exercised end-to-end. Swap the endpoints/payloads
 * below for the real contract once Tema 01 is available.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly httpService = inject(HttpGenericService);
  private readonly router = inject(Router);
  private readonly cohortMembershipService = inject(CohortMembershipService);

  /** Signal indicating if the user is currently authenticated */
  readonly isAuthenticated = signal(false);

  /** Signal holding the current user data, or null if not logged in */
  readonly currentUser = signal<User | null>(null);

  /** Computed signal for the current user's role */
  readonly roles = computed(() => this.currentUser()?.role);

  /**
   * Attempts to log in with the provided credentials.
   * TODO: Replace `/v1/auth/login` with the real endpoint/payload once Tema 01 exists.
   * @param credentials The user's login credentials
   * @returns An observable that resolves when the login completes
   */
  login(credentials: LoginCredentials): Observable<void> {
    return this.httpService.post<User>('/v1/auth/login', credentials).pipe(
      tap(user => {
        this.currentUser.set(user);
        this.isAuthenticated.set(true);
      }),
      map(() => undefined),
    );
  }

  /**
   * Logs out the current user and redirects to login.
   * TODO: Replace `/v1/auth/logout` with the real endpoint once Tema 01 exists.
   */
  logout(): void {
    this.httpService.post('/v1/auth/logout', {}).subscribe({
      next: () => this.clearSession(),
      error: () => this.clearSession(),
    });
  }

  /**
   * Checks the current session status. Usually called on app initialization.
   * TODO: Replace `/v1/auth/me` with the real endpoint once Tema 01 exists.
   * @returns An observable that resolves when the session check completes
   */
  checkSession(): Observable<void> {
    return this.httpService.get<User>('/v1/auth/me').pipe(
      tap(user => {
        this.currentUser.set(user);
        this.isAuthenticated.set(true);
      }),
      map(() => undefined),
      catchError(() => {
        this.clearSession(false);
        return of(undefined);
      }),
    );
  }

  /**
   * Clears local session state, including any cached Course Cohort
   * membership, so a following session never reuses another user's
   * permissions.
   * @param redirect Whether to redirect to the login page
   */
  private clearSession(redirect = true): void {
    this.currentUser.set(null);
    this.isAuthenticated.set(false);
    this.cohortMembershipService.clearAll();
    if (redirect) {
      void this.router.navigate(['/login']);
    }
  }
}
