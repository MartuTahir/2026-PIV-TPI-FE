import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ArcadeChoiceDoorComponent } from './arcade-choice-door.component';

describe('ArcadeChoiceDoorComponent', () => {
  let fixture: ComponentFixture<ArcadeChoiceDoorComponent>;

  beforeEach(() => {
    fixture = TestBed.createComponent(ArcadeChoiceDoorComponent);
    fixture.componentRef.setInput('letter', 'B');
    fixture.componentRef.setInput('gapLabel', 'Espacio 2');
  });

  it('keeps the option plaque and the first gap label inside the door drawing', () => {
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('.door-sign')?.textContent).toContain('B');
    expect(host.querySelector('.gap-tag')?.textContent).toContain('Espacio 2');

    fixture.componentRef.setInput('gapLabel', null);
    fixture.detectChanges();
    expect(host.querySelector('.gap-tag')).toBeNull();
  });

  it('draws no letter sign when nobody picks the chest by hand (autopilot)', () => {
    fixture.componentRef.setInput('letter', null);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.door-sign')).toBeNull();
  });
});
