import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CourseCsvButtonComponent } from './course-csv-button.component';

describe('CourseCsvButtonComponent', () => {
  let fixture: ComponentFixture<CourseCsvButtonComponent>;
  let component: CourseCsvButtonComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CourseCsvButtonComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CourseCsvButtonComponent);
    component = fixture.componentInstance;
  });

  const buttonElement = (): HTMLButtonElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector('button');

  it('renders with "Descargar CSV" and disabled when no courseId is set', () => {
    fixture.detectChanges();

    const btn = buttonElement();
    expect(btn).not.toBeNull();
    expect(btn?.textContent?.trim()).toBe('Descargar CSV');
    expect(component.isDisabled()).toBe(true);
    expect(btn?.disabled).toBe(true);
  });

  it('is enabled when a valid courseId is provided', () => {
    fixture.componentRef.setInput('courseId', 'CURS-101');
    fixture.detectChanges();

    expect(component.isDisabled()).toBe(false);
    expect(buttonElement()?.disabled).toBe(false);
  });

  it('displays "Descargando..." and is disabled when downloading is true', () => {
    fixture.componentRef.setInput('courseId', 'CURS-101');
    fixture.componentRef.setInput('downloading', true);
    fixture.detectChanges();

    const btn = buttonElement();
    expect(component.isDisabled()).toBe(true);
    expect(btn?.disabled).toBe(true);
    expect(btn?.textContent?.trim()).toBe('Descargando...');
  });

  it('is disabled when disabled input is true even with valid courseId', () => {
    fixture.componentRef.setInput('courseId', 'CURS-101');
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    expect(component.isDisabled()).toBe(true);
    expect(buttonElement()?.disabled).toBe(true);
  });

  it('emits download event with parameters when clicked', () => {
    const downloadSpy = vi.fn();
    component.download.subscribe(downloadSpy);

    fixture.componentRef.setInput('courseId', 'CURS-101');
    fixture.componentRef.setInput('from', '2026-09-18');
    fixture.componentRef.setInput('to', '2026-10-18');
    fixture.componentRef.setInput('filename', 'custom-report.csv');
    fixture.detectChanges();

    buttonElement()?.click();

    expect(downloadSpy).toHaveBeenCalledWith({
      courseId: 'CURS-101',
      from: '2026-09-18',
      to: '2026-10-18',
      filename: 'custom-report.csv',
    });
  });

  it('normalizes blank or whitespace filename to undefined', () => {
    const downloadSpy = vi.fn();
    component.download.subscribe(downloadSpy);

    fixture.componentRef.setInput('courseId', 'CURS-101');
    fixture.componentRef.setInput('filename', '   ');
    fixture.detectChanges();

    buttonElement()?.click();

    expect(downloadSpy).toHaveBeenCalledWith({
      courseId: 'CURS-101',
      from: undefined,
      to: undefined,
      filename: undefined,
    });
  });

  it('does not emit download when clicked while disabled', () => {
    const downloadSpy = vi.fn();
    component.download.subscribe(downloadSpy);

    fixture.componentRef.setInput('courseId', 'CURS-101');
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    component.requestDownload();

    expect(downloadSpy).not.toHaveBeenCalled();
  });
});
