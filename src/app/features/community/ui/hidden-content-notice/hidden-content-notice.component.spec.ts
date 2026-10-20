import { ComponentFixture, TestBed } from '@angular/core/testing';

import { of, throwError } from 'rxjs';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ApiError, type ProblemDetails } from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import { CommunityService } from '../../data-access/community.service';
import { HiddenContentNoticeComponent } from './hidden-content-notice.component';

/** Problem the backend answers, as the shared error model carries it. */
function problem(slug: string, status: number): ApiError {
  const body: ProblemDetails = {
    type: `https://tpi/errors/${slug}`,
    title: slug,
    status,
    detail: slug,
    instance: '/api/community',
    requestId: 'req-1',
  };
  return new ApiError(body, slug as never);
}

describe('HiddenContentNoticeComponent', () => {
  let fixture: ComponentFixture<HiddenContentNoticeComponent>;
  let host: HTMLElement;
  let moderate: ReturnType<typeof vi.fn>;

  const show = (): void => fixture.detectChanges();

  const restoreButton = (): HTMLButtonElement => {
    const button = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(
      candidate => candidate.textContent?.trim() === 'Restaurar',
    );
    if (!button) throw new Error('Restore action not rendered');
    return button;
  };

  const reasonField = (): HTMLTextAreaElement => {
    const field = host.querySelector<HTMLTextAreaElement>(
      'app-community-moderation-decision-modal generic-textarea textarea',
    );
    if (!field) throw new Error('Reason textarea not rendered');
    return field;
  };

  const typeReason = (text: string): void => {
    const field = reasonField();
    field.value = text;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  const confirmRestore = (): void => {
    const button = Array.from(
      host.querySelectorAll<HTMLButtonElement>('app-community-moderation-decision-modal button'),
    ).find(candidate => candidate.textContent?.trim() === 'Restaurar contenido');
    if (!button) throw new Error('Confirm action not rendered');
    button.click();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    moderate = vi.fn(() => of({}));

    await TestBed.configureTestingModule({
      imports: [HiddenContentNoticeComponent],
      providers: [provideSpanishI18n(), { provide: CommunityService, useValue: { moderate } }],
    }).compileComponents();

    fixture = TestBed.createComponent(HiddenContentNoticeComponent);
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.componentRef.setInput('targetType', 'ANSWER');
    fixture.componentRef.setInput('targetId', 'answer-4');
    show();
    host = fixture.nativeElement as HTMLElement;
  });

  it('marks the place of the content as hidden, whatever the reader may do', () => {
    expect(host.querySelector('generic-badge')?.textContent).toContain('Oculto');
  });

  it('shows the reason of the report as a badge when the host knows it', () => {
    fixture.componentRef.setInput('reason', 'OFFENSIVE');
    show();

    expect(host.textContent).toContain('Ofensivo');
  });

  it('explains the moderation reason with the text the backend left', () => {
    fixture.componentRef.setInput('reasonText', 'insultos');
    show();

    expect(host.querySelector('.hidden-reason')?.textContent).toContain(
      'Contenido oculto por moderación · razón: «insultos»',
    );
  });

  it('says who hid the content and when, with the parts it knows', () => {
    fixture.componentRef.setInput('moderatorName', 'Marta');
    show();
    expect(host.querySelector('.hidden-byline')?.textContent).toContain('Oculto por Marta');

    fixture.componentRef.setInput('hiddenAt', '2026-10-19T14:05:00Z');
    show();
    expect(host.querySelector('.hidden-byline')?.textContent).toContain('Oculto por Marta · ');
  });

  it('offers no restore to a reader who is not a moderator, and nothing is sent', () => {
    expect(host.querySelector('section')).not.toBeNull();
    expect(
      Array.from(host.querySelectorAll('button')).some(
        candidate => candidate.textContent?.trim() === 'Restaurar',
      ),
    ).toBe(false);
    expect(moderate).not.toHaveBeenCalled();
  });

  it('lets a moderator restore, and only after writing a reason', () => {
    fixture.componentRef.setInput('canRestore', true);
    show();

    restoreButton().click();
    fixture.detectChanges();

    expect(reasonField()).not.toBeNull();
    expect(moderate).not.toHaveBeenCalled();
  });

  it('restores the content with the reason it was given and reports it upstream', () => {
    let restored = 0;
    fixture.componentInstance.restored.subscribe(() => restored++);
    fixture.componentRef.setInput('canRestore', true);
    fixture.componentRef.setInput('reportId', 'report-7');
    show();

    restoreButton().click();
    fixture.detectChanges();
    typeReason('  ya no incumple  ');
    confirmRestore();

    expect(moderate).toHaveBeenCalledWith('ANSWER', 'answer-4', {
      action: 'RESTORE',
      reason: 'ya no incumple',
      reportId: 'report-7',
    });
    expect(
      TestBed.inject(ToastService)
        .toasts()
        .some(t => t.message.includes('Contenido restaurado')),
    ).toBe(true);
    expect(restored).toBe(1);
  });

  it('shows the failure the backend answered and keeps the dialog open', () => {
    moderate.mockReturnValue(throwError(() => problem('conflict', 409)));
    fixture.componentRef.setInput('canRestore', true);
    show();

    restoreButton().click();
    fixture.detectChanges();
    typeReason('algo');
    confirmRestore();

    expect(
      host.querySelector('app-community-moderation-decision-modal generic-callout[tone="danger"]')
        ?.textContent,
    ).toContain('Otro moderador ya cambió este contenido');
  });

  it('clears a previous failure when the moderator asks to restore again', () => {
    moderate.mockReturnValue(throwError(() => problem('conflict', 409)));
    fixture.componentRef.setInput('canRestore', true);
    show();

    restoreButton().click();
    fixture.detectChanges();
    typeReason('algo');
    confirmRestore();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    restoreButton().click();
    fixture.detectChanges();

    expect(
      host.querySelector('app-community-moderation-decision-modal generic-callout[tone="danger"]'),
    ).toBeNull();
  });
});
