import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ArcadeChoiceDoorComponent } from './arcade-choice-door.component';

describe('ArcadeChoiceDoorComponent', () => {
  let fixture: ComponentFixture<ArcadeChoiceDoorComponent>;

  beforeEach(() => {
    fixture = TestBed.createComponent(ArcadeChoiceDoorComponent);
    fixture.componentRef.setInput('letter', 'B');
    fixture.componentRef.setInput('gapLabel', 'Hueco 2');
  });

  it('keeps the option plaque and the first gap label inside the door drawing', () => {
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('.door-sign')?.textContent).toContain('B');
    expect(host.querySelector('.gap-tag')?.textContent).toContain('Hueco 2');

    fixture.componentRef.setInput('gapLabel', null);
    fixture.detectChanges();
    expect(host.querySelector('.gap-tag')).toBeNull();
  });
});
