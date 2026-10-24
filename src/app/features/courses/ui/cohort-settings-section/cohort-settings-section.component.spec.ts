import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CohortSettingsSectionComponent } from './cohort-settings-section.component';

describe('CohortSettingsSectionComponent', () => {
  let fixture: ComponentFixture<CohortSettingsSectionComponent>;
  let component: CohortSettingsSectionComponent;

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function summary(): HTMLElement {
    return host().querySelector<HTMLElement>('generic-disclosure .head')!;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortSettingsSectionComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(CohortSettingsSectionComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('title', 'Apariencia');
    fixture.componentRef.setInput('icon', 'palette');
    fixture.componentRef.setInput('summary', 'Color: sin personalizar');
    fixture.detectChanges();
  });

  it('shows the title, the summary and the icon tile in its header', () => {
    expect(summary().querySelector('h2')?.textContent).toContain('Apariencia');
    expect(summary().querySelector('.tpi-disc-sum')?.textContent).toContain(
      'Color: sin personalizar',
    );
    expect(summary().querySelector('.tile generic-icon')).toBeTruthy();
  });

  it('keeps the chevron at the end of the header', () => {
    expect(summary().lastElementChild?.classList).toContain('chevron');
  });

  it('starts closed and opens from the header button', async () => {
    const toggle = summary().querySelector<HTMLButtonElement>('button[aria-expanded]')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    toggle.click();
    await fixture.whenStable();

    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(component.open()).toBe(true);
  });

  it('opens and closes from the bound value', () => {
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    expect(summary().querySelector('button[aria-expanded]')?.getAttribute('aria-expanded')).toBe(
      'true',
    );

    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    expect(summary().querySelector('button[aria-expanded]')?.getAttribute('aria-expanded')).toBe(
      'false',
    );
  });

  it('carries no mark while it is untouched', () => {
    expect(host().classList).not.toContain('is-modified');
    expect(host().classList).not.toContain('is-invalid');
    expect(host().classList).not.toContain('is-danger');
  });

  it('marks pending changes', () => {
    fixture.componentRef.setInput('state', 'modified');
    fixture.detectChanges();

    expect(host().classList).toContain('is-modified');
    expect(host().classList).not.toContain('is-invalid');
  });

  it('marks an invalid field', () => {
    fixture.componentRef.setInput('state', 'invalid');
    fixture.detectChanges();

    expect(host().classList).toContain('is-invalid');
    expect(host().classList).not.toContain('is-modified');
  });

  it('switches back to no mark once the state is cleared', () => {
    fixture.componentRef.setInput('state', 'invalid');
    fixture.detectChanges();
    fixture.componentRef.setInput('state', 'idle');
    fixture.detectChanges();

    expect(host().classList).not.toContain('is-invalid');
  });

  it('takes the danger tone for destructive actions', () => {
    fixture.componentRef.setInput('tone', 'danger');
    fixture.detectChanges();

    expect(host().classList).toContain('is-danger');
  });

  it('shows no icon tile when it has no icon', () => {
    fixture.componentRef.setInput('icon', null);
    fixture.detectChanges();

    expect(summary().querySelector('.tile')).toBeNull();
  });

  it('shows no summary line when the summary is empty', () => {
    fixture.componentRef.setInput('summary', '');
    fixture.detectChanges();

    expect(summary().querySelector('.tpi-disc-sum')).toBeNull();
  });
});
