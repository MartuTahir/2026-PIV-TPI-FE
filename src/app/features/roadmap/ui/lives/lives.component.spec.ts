import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { LivesComponent } from './lives.component';

describe('LivesComponent course maximum', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [LivesComponent],
      providers: [provideSpanishI18n()],
    }),
  );

  it.each([1, 5, 7])('renders the explicitly supplied maximum %s', max => {
    const fixture = TestBed.createComponent(LivesComponent);
    fixture.componentRef.setInput('current', 2);
    fixture.componentRef.setInput('max', max);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('app-pixel-icon')).toHaveLength(max);
    expect(root.querySelector('.lives')?.getAttribute('aria-label')).toContain(String(max));
  });

  it('updates hearts when the caller changes the maximum', () => {
    const fixture = TestBed.createComponent(LivesComponent);
    fixture.componentRef.setInput('current', 2);
    fixture.componentRef.setInput('max', 5);
    fixture.detectChanges();
    fixture.componentRef.setInput('max', 1);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('app-pixel-icon')).toHaveLength(
      1,
    );
  });

  it('marks the hearts an open attempt is holding, with a lock and in the label', () => {
    const fixture = TestBed.createComponent(LivesComponent);
    fixture.componentRef.setInput('current', 2);
    fixture.componentRef.setInput('max', 3);
    fixture.componentRef.setInput('reserved', 1);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('app-pixel-icon')).toHaveLength(3);
    expect(root.querySelectorAll('generic-icon.lock')).toHaveLength(1);
    expect(root.querySelector('.lives')?.getAttribute('aria-label')).toContain('reservadas: 1');
  });

  it('draws no lock when nothing is reserved', () => {
    const fixture = TestBed.createComponent(LivesComponent);
    fixture.componentRef.setInput('current', 2);
    fixture.componentRef.setInput('max', 3);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('generic-icon.lock')).toHaveLength(0);
    expect(root.querySelector('.lives')?.getAttribute('aria-label')).not.toContain('reservadas');
  });

  it('never locks more hearts than the ones it filled', () => {
    const fixture = TestBed.createComponent(LivesComponent);
    fixture.componentRef.setInput('current', 1);
    fixture.componentRef.setInput('max', 3);
    fixture.componentRef.setInput('reserved', 5);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('generic-icon.lock')).toHaveLength(1);
  });

  it('does not silently invent three lives when max is omitted', () => {
    const fixture = TestBed.createComponent(LivesComponent);
    fixture.componentRef.setInput('current', 2);
    expect(() => fixture.detectChanges()).toThrow(/required|NG0950/i);
  });
});
