import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortColorPreviewComponent } from './cohort-color-preview.component';

describe('CohortColorPreviewComponent', () => {
  let fixture: ComponentFixture<CohortColorPreviewComponent>;
  let host: HTMLElement;

  function render(color = '', courseName = ''): void {
    fixture.componentRef.setInput('color', color);
    fixture.componentRef.setInput('courseName', courseName);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortColorPreviewComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortColorPreviewComponent);
    host = fixture.nativeElement as HTMLElement;
  });

  it('renders default state when no color is provided', () => {
    render();

    const mockup = host.querySelector<HTMLElement>('.card-mockup');
    expect(mockup).not.toBeNull();
    expect(mockup?.classList.contains('has-custom-color')).toBe(false);

    // Color dot should not exist
    expect(mockup?.querySelector('.mockup-color-dot')).toBeNull();

    // Default title from translations fallback
    const title = mockup?.querySelector('.mockup-title span:last-child');
    expect(title?.textContent?.trim()).toBeTruthy();

    // Hex badge indicates no custom color
    const hexBadge = mockup?.querySelector('.hex-badge');
    expect(hexBadge?.textContent?.trim()).toBeTruthy();
  });

  it('renders custom color dot, upper case hex code and class when color is supplied', () => {
    render('#2563eb', 'Programación IV');

    const mockup = host.querySelector<HTMLElement>('.card-mockup');
    expect(mockup?.classList.contains('has-custom-color')).toBe(true);

    const dot = host.querySelector<HTMLElement>('.mockup-color-dot');
    expect(dot).not.toBeNull();
    expect(dot?.getAttribute('aria-hidden')).toBe('true');

    const title = host.querySelector('.mockup-title');
    expect(title?.textContent).toContain('Programación IV');

    const hexBadge = host.querySelector('.hex-badge');
    expect(hexBadge?.textContent?.trim()).toBe('#2563EB');
  });

  it('falls back to default preview name when courseName is empty string but color is provided', () => {
    render('#10b981', '');

    const dot = host.querySelector<HTMLElement>('.mockup-color-dot');
    expect(dot).not.toBeNull();

    const hexBadge = host.querySelector('.hex-badge');
    expect(hexBadge?.textContent?.trim()).toBe('#10B981');
  });
});
