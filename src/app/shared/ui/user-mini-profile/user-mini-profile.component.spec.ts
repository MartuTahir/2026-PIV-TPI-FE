import { HttpErrorResponse } from '@angular/common/http';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n, spanishSubset } from '../../../core/i18n/i18n-testing';
import { MiniProfile } from '../../../core/models/mini-profile.model';
import { ApiError } from '../../../core/models/problem-details.model';
import { MiniProfileService } from '../../../core/services/mini-profile.service';
import { UserMiniProfileComponent } from './user-mini-profile.component';

const CARD: MiniProfile = {
  id: 'u-1',
  firstNames: 'Ana',
  lastNames: 'Torres',
  githubUsername: 'anat',
  avatarUrl: null,
  bannerUrl: null,
  description: 'Me gusta el backend',
};

@Component({
  imports: [UserMiniProfileComponent],
  template: `
    <app-user-mini-profile userId="u-1" name="Ana Torres">
      <span class="visible-name">Ana Torres</span>
    </app-user-mini-profile>
  `,
})
class Host {}

class MiniProfileServiceStub {
  requested: string[] = [];
  response = new Subject<MiniProfile>();

  get(id: string): Observable<MiniProfile> {
    this.requested.push(id);
    return this.response;
  }
}

describe('UserMiniProfileComponent', () => {
  let fixture: ComponentFixture<Host>;
  let service: MiniProfileServiceStub;

  const trigger = (): HTMLButtonElement =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '.tpi-popover-trigger',
    )!;
  const panelText = (): string => document.body.querySelector('[role="dialog"]')?.textContent ?? '';

  const open = async (): Promise<void> => {
    trigger().click();
    fixture.detectChanges();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    service = new MiniProfileServiceStub();
    await TestBed.configureTestingModule({
      imports: [Host],
      providers: [
        provideRouter([]),
        provideFakeI18n(spanishSubset('userMiniProfile')),
        { provide: MiniProfileService, useValue: service },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('names the trigger after the person and shows the projected content', () => {
    expect(trigger().getAttribute('aria-label')).toBe('Ver mini perfil de Ana Torres');
    expect(trigger().querySelector('.visible-name')?.textContent).toBe('Ana Torres');
  });

  it('does not read the card until it opens', () => {
    expect(service.requested).toEqual([]);
  });

  it('reads the card of the account when it opens and shows it', async () => {
    await open();
    expect(service.requested).toEqual(['u-1']);

    service.response.next(CARD);
    fixture.detectChanges();

    expect(panelText()).toContain('Ana Torres');
    expect(panelText()).toContain('@anat');
    expect(panelText()).toContain('Me gusta el backend');
    const link = document.body.querySelector<HTMLAnchorElement>('[role="dialog"] a')!;
    expect(link.getAttribute('href')).toBe('/profile/public/u-1');
  });

  it('says the person is unavailable when the account answers 404', async () => {
    await open();
    service.response.error(new HttpErrorResponse({ status: 404 }));
    fixture.detectChanges();

    expect(panelText()).toContain('Esta persona ya no está disponible.');
  });

  it('says the person is unavailable when the interceptor turns the 404 into an ApiError', async () => {
    await open();
    service.response.error(
      new ApiError(
        {
          type: 'https://tpi.utn.frc/errors/route-not-found',
          title: 'Route not found',
          status: 404,
          detail: 'The requested route does not exist.',
          instance: '/api/users/profile/u-1/mini',
          requestId: 'r-1',
        },
        null,
      ),
    );
    fixture.detectChanges();

    expect(panelText()).toContain('Esta persona ya no está disponible.');
  });

  it('offers a retry when the card cannot be loaded', async () => {
    await open();
    service.response.error(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();
    expect(panelText()).toContain('No pudimos cargar el perfil.');

    service.response = new Subject<MiniProfile>();
    document.body.querySelector<HTMLButtonElement>('[role="dialog"] button')!.click();
    fixture.detectChanges();

    expect(service.requested).toEqual(['u-1', 'u-1']);
  });
});
