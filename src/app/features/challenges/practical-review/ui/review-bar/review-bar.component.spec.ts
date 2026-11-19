import { ComponentFixture, TestBed } from '@angular/core/testing';

import { describe, expect, it } from 'vitest';

import { provideSystemSettingsTesting } from '../../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { PublishRequest } from '../../data-access/code-review.models';
import { ReviewBarComponent } from './review-bar.component';

const render = (
  patch: Record<string, unknown> = {},
): {
  fixture: ComponentFixture<ReviewBarComponent>;
  published: PublishRequest[];
} => {
  TestBed.configureTestingModule({
    imports: [ReviewBarComponent],
    providers: [provideSystemSettingsTesting(), provideSpanishI18n()],
  });
  const fixture = TestBed.createComponent(ReviewBarComponent);
  const inputs: Record<string, unknown> = { reviewReady: true, ...patch };
  for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
  const result = { fixture, published: [] as PublishRequest[] };
  fixture.componentInstance.reviewPublish.subscribe(request => result.published.push(request));
  fixture.detectChanges();
  return result;
};

const text = (fixture: ComponentFixture<ReviewBarComponent>): string =>
  (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';

describe('ReviewBarComponent', () => {
  it('shows one small button that publishes the draft comments, and nothing else', () => {
    const { fixture } = render({ draftCount: 2 });

    expect(text(fixture)).toContain('Publicar 2 comentarios');
    expect(text(fixture)).not.toContain('Re-corregir');
    expect(text(fixture)).not.toContain('Ajustar nota');
    expect(text(fixture)).not.toContain('Editar rúbrica');
    TestBed.resetTestingModule();

    const single = render({ draftCount: 1 });
    expect(text(single.fixture)).toContain('Publicar 1 comentario');
  });

  it('renders nothing while the draft holds no comments and nothing failed', () => {
    const { fixture } = render({ draftCount: 0 });
    expect((fixture.nativeElement as HTMLElement).querySelector('.review-bar')).toBeNull();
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

  it('shows the failure of a deletion in the bar', () => {
    const { fixture } = render({ reviewError: { action: 'delete', kind: 'failed', fields: [] } });
    expect(fixture.componentInstance.barNotice()).toBe('practicalReview.code.review.errors.failed');
  });
});
