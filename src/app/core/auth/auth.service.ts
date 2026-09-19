import { Injectable, signal, computed, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap, catchError, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { User, LoginCredentials } from '../../features/auth/data-access/auth.models';
import { Router } from '@angular/router';

/**
 * Service to manage authentication state and operations.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  /** Signal indicating if the user is currently authenticated */
  readonly isAuthenticated = signal(false);
  
  /** Signal holding the current user data, or null if not logged in */
  readonly currentUser = signal<User | null>(null);
  
  /** Computed signal for the current user's role */
  readonly roles = computed(() => this.currentUser()?.role);

  /**
   * Attempts to log in with the provided credentials.
   * @param credentials The user's login credentials
   * @returns An observable that resolves when the login completes
   */
  login(credentials: LoginCredentials): Observable<void> {
    return this.http.post<User>(`${environment.apiUrl}/auth/login`, credentials).pipe(
      tap((user) => {
        this.currentUser.set(user);
        this.isAuthenticated.set(true);
      }),
      tap(() => undefined) // Map to void
    );
  }

  /**
   * Logs out the current user and redirects to login.
   */
  logout(): void {
    this.http.post(`${environment.apiUrl}/auth/logout`, {}).subscribe({
      next: () => this.clearSession(),
      error: () => this.clearSession(),
    });
  }

  /**
   * Checks the current session status. Usually called on app initialization.
   * @returns An observable that resolves when the session check completes
   */
  checkSession(): Observable<void> {
    return this.http.get<User>(`${environment.apiUrl}/auth/me`).pipe(
      tap((user) => {
        this.currentUser.set(user);
        this.isAuthenticated.set(true);
      }),
      catchError(() => {
        this.clearSession(false);
        return of(undefined);
      }),
      tap(() => undefined) // Map to void
    );
  }

  /**
   * Clears local session state.
   * @param redirect Whether to redirect to the login page
   */
  private clearSession(redirect = true): void {
    this.currentUser.set(null);
    this.isAuthenticated.set(false);
    if (redirect) {
      this.router.navigate(['/login']);
    }
  }
}
