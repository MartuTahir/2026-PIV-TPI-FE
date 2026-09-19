import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

/**
 * Service to manage onboarding operations.
 */
@Injectable({ providedIn: 'root' })
export class OnboardingService {
  private readonly http = inject(HttpClient);

  /**
   * Link a user's GitHub account.
   * @param username The GitHub username
   */
  linkGithub(username: string): Observable<void> {
    return this.http.post<void>(`${environment.apiUrl}/onboarding/github`, { username });
  }

  /**
   * Save the selected avatar.
   * @param avatarId The avatar identifier
   */
  saveAvatar(avatarId: string): Observable<void> {
    return this.http.post<void>(`${environment.apiUrl}/onboarding/avatar`, { avatarId });
  }

  /**
   * Mark the onboarding tour as completed.
   */
  completeTour(): Observable<void> {
    return this.http.post<void>(`${environment.apiUrl}/onboarding/complete`, {});
  }
}
