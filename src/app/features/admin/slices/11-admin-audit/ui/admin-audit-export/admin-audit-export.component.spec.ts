import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AuditExportFormat, MAX_EXPORT_ROWS } from '../../data-access/admin-audit.models';
import { AdminAuditExportComponent } from './admin-audit-export.component';

describe('AdminAuditExportComponent', () => {
  let fixture: ComponentFixture<AdminAuditExportComponent>;
  let requested: AuditExportFormat[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminAuditExportComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminAuditExportComponent);
    requested = [];
    fixture.componentInstance.exportRequested.subscribe(format => requested.push(format));
  });

  function buttons(): HTMLElement[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('generic-button'),
    );
  }

  it('render_enabled_showsBothFormatsAndTheCap', () => {
    // GIVEN / WHEN
    fixture.detectChanges();

    // THEN
    const labels = buttons().map(button => button.textContent?.trim());
    expect(labels).toEqual(['Exportar JSON', 'Exportar CSV']);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      `hasta ${MAX_EXPORT_ROWS} registros`,
    );
  });

  function innerButtons(): HTMLButtonElement[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        'generic-button button',
      ),
    );
  }

  it('click_eachButton_emitsItsOwnFormat', () => {
    // GIVEN
    fixture.detectChanges();
    const [json, csv] = innerButtons();

    // WHEN
    csv.click();
    json.click();

    // THEN
    expect(requested).toEqual(['csv', 'json']);
  });

  it('click_disabled_emitsNothing', () => {
    // GIVEN
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    // WHEN
    innerButtons().forEach(button => button.click());

    // THEN
    expect(requested).toEqual([]);
  });

  it('request_enabled_emitsThePickedFormat', () => {
    // GIVEN
    fixture.detectChanges();

    // WHEN
    fixture.componentInstance.request('json');
    fixture.componentInstance.request('csv');

    // THEN
    expect(requested).toEqual(['json', 'csv']);
  });

  it('request_disabled_emitsNothing', () => {
    // GIVEN
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    // WHEN
    fixture.componentInstance.request('csv');

    // THEN
    expect(requested).toEqual([]);
  });

  it('request_whileExporting_emitsNothingAndShowsProgress', () => {
    // GIVEN
    fixture.componentRef.setInput('exporting', true);
    fixture.detectChanges();

    // WHEN
    fixture.componentInstance.request('json');

    // THEN
    expect(requested).toEqual([]);
    expect(buttons().every(button => button.textContent?.trim() === 'Exportando...')).toBe(true);
  });
});
