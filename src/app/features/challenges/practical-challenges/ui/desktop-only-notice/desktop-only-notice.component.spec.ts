import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DesktopOnlyNoticeComponent } from './desktop-only-notice.component';

describe('DesktopOnlyNoticeComponent', () => {
  let fixture: ComponentFixture<DesktopOnlyNoticeComponent>;

  const nativeText = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [DesktopOnlyNoticeComponent] });
    fixture = TestBed.createComponent(DesktopOnlyNoticeComponent);
    fixture.detectChanges();
  });

  it('informs that access requires a computer', () => {
    const content = nativeText();
    expect(content).toContain('Requiere una computadora');
    expect(content).toContain('Abrí este intento desde una computadora');
  });

  it('never presents a resolution space or release tools', () => {
    const content = nativeText();
    expect(content).not.toMatch(/Espacio de resolución|Guardar borrador|editor/i);
  });

  it('renders a device icon marked as decorative', () => {
    const icon = (fixture.nativeElement as HTMLElement).querySelector('svg') as SVGElement | null;
    expect(icon?.closest('[aria-hidden="true"]')).not.toBeNull();
  });
});
