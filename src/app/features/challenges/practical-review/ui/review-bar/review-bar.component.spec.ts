import { ComponentFixture, TestBed } from '@angular/core/testing';

import { describe, expect, it } from 'vitest';

import { provideSystemSettingsTesting } from '../../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { PublishRequest, Regrade } from '../../data-access/code-review.models';
import { ReviewBarComponent } from './review-bar.component';

const render = (
  patch: Record<string, unknown> = {},
): {
  fixture: ComponentFixture<ReviewBarComponent>;
  published: PublishRequest[];
  regrades: number;
} => {
  TestBed.configureTestingModule({
    imports: [ReviewBarComponent],
    providers: [provideSystemSettingsTesting(), provideSpanishI18n()],
  });
  const fixture = TestBed.createComponent(ReviewBarComponent);
  const inputs: Record<string, unknown> = { reviewReady: true, ...patch };
  for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
  const result = { fixture, published: [] as PublishRequest[], regrades: 0 };
  fixture.componentInstance.reviewPublish.subscribe(request => result.published.push(request));
  fixture.componentInstance.regradeRequest.subscribe(() => result.regrades++);
  fixture.detectChanges();
  return result;
};

const text = (fixture: ComponentFixture<ReviewBarComponent>): string =>
  (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';

const button = (label: string): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll('button')).find(
    element => element.textContent?.trim() === label,
  );

const regrade = (patch: Partial<Regrade>): Regrade =>
  ({ status: 'COMPLETED', quality: 80, verdict: 'PASSED', ...patch }) as Regrade;

describe('ReviewBarComponent', () => {
  it('only handles the comments: no grade, no rubric, no adjust action', () => {
    const { fixture } = render({ draftCount: 2 });

    expect(text(fixture)).toContain('2 comentarios');
    expect(text(fixture)).toContain('Publicar revisión');
    expect(text(fixture)).not.toContain('Ajustar nota');
    expect(text(fixture)).not.toContain('Nota vigente');
    expect(text(fixture)).not.toContain('Editar rúbrica');
  });

  it('says there is nothing pending once the draft was read', () => {
    const { fixture } = render({ draftCount: 0 });
    expect(text(fixture)).toContain('Sin revisión pendiente');
  });

  it('publishes the summary of the comments and clears it when the request ends', () => {
    const { fixture, published } = render({ draftCount: 1 });
    const component = fixture.componentInstance;

    component.openPublish();
    component.publishSummary.set('  Buen trabajo  ');
    component.confirmPublish();
    expect(published).toEqual([{ summary: 'Buen trabajo' }]);

    fixture.componentRef.setInput('reviewBusy', true);
    fixture.detectChanges();
    fixture.componentRef.setInput('reviewBusy', false);
    fixture.detectChanges();
    expect(component.publishOpen()).toBe(false);
    expect(component.publishSummary()).toBe('');
  });

  it('publishes without a summary as null and keeps the modal open when the request fails', () => {
    const { fixture, published } = render();
    const component = fixture.componentInstance;

    component.openPublish();
    component.confirmPublish();
    expect(published).toEqual([{ summary: null }]);

    fixture.componentRef.setInput('reviewBusy', true);
    fixture.detectChanges();
    fixture.componentRef.setInput('reviewError', {
      action: 'publish',
      kind: 'conflict',
      fields: [],
    });
    fixture.componentRef.setInput('reviewBusy', false);
    fixture.detectChanges();
    expect(component.publishOpen()).toBe(true);
    expect(component.publishNotice()).toBe('practicalReview.code.review.errors.conflictPublish');
  });

  it('waits for the draft to be read and for the requests in flight before it publishes', () => {
    const waiting = render({ reviewReady: false });
    expect(waiting.fixture.componentInstance.canPublish()).toBe(false);
    waiting.fixture.componentInstance.openPublish();
    expect(waiting.fixture.componentInstance.publishOpen()).toBe(false);
    TestBed.resetTestingModule();

    const busy = render({ reviewBusy: true });
    expect(busy.fixture.componentInstance.canPublish()).toBe(false);
  });

  it('asks for the re-correction only when there is a suggestion, and shows its result', () => {
    const idle = render({ regradeAvailable: true });
    expect(idle.fixture.componentInstance.canRegrade()).toBe(true);
    button('Re-corregir con sugerencias')?.click();
    expect(idle.regrades).toBe(1);
    TestBed.resetTestingModule();

    const hinted = render({ regradeAvailable: false, regradeNeedsSuggestion: true });
    expect(hinted.fixture.componentInstance.canRegrade()).toBe(false);
    expect(text(hinted.fixture)).toContain('Publicá una revisión con al menos un cambio sugerido');
    TestBed.resetTestingModule();

    const done = render({ regradeAvailable: true, regrade: regrade({}) });
    expect(done.fixture.componentInstance.regradeResult()).toContain('80');
    TestBed.resetTestingModule();

    const pending = render({ regradeAvailable: true, regrade: regrade({ status: 'PENDING' }) });
    expect(pending.fixture.componentInstance.canRegrade()).toBe(false);
  });

  it('hides the re-correction when the feature is off', () => {
    const { fixture } = render({ regradeHidden: true });
    expect(text(fixture)).not.toContain('Re-corregir con sugerencias');
    expect(text(fixture)).not.toContain('Publicá una revisión con al menos');
  });

  it('shows the failure of a deletion in the bar', () => {
    const { fixture } = render({ reviewError: { action: 'delete', kind: 'failed', fields: [] } });
    expect(fixture.componentInstance.barNotice()).toBe('practicalReview.code.review.errors.failed');
  });
});
