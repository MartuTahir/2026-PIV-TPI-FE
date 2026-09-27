import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, of, switchMap } from 'rxjs';

import { GenericBadge, GenericCard, GenericSpinner, GenericTitle } from '@2026-p4-fe/ui';

import { ProfileService } from '../../data-access/profile.service';

@Component({
  selector: 'app-public-profile-page',
  standalone: true,
  imports: [GenericSpinner, GenericCard, GenericTitle, GenericBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './public-profile-page.component.html',
  styleUrl: './public-profile-page.component.css',
})
export class PublicProfilePageComponent {
  private readonly profileService = inject(ProfileService);
  readonly id = input.required<string>();

  protected readonly profile = toSignal(
    toObservable(this.id).pipe(
      switchMap(id => this.profileService.getPublicProfile(id).pipe(catchError(() => of(null)))),
    ),
    { initialValue: undefined },
  );
}
