import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ArcadeActorComponent } from './arcade-actor.component';

describe('ArcadeActorComponent', () => {
  let fixture: ComponentFixture<ArcadeActorComponent>;

  beforeEach(() => {
    fixture = TestBed.createComponent(ArcadeActorComponent);
    fixture.componentRef.setInput('mode', 'npc');
    fixture.componentRef.setInput('spriteStyle', { 'background-image': 'url(sprite.png)' });
  });

  it('exposes a graded bubble as a named image while keeping the sprite sheet', () => {
    fixture.componentRef.setInput('outcome', 'partial');
    fixture.componentRef.setInput('outcomeLabel', 'Pregunta 1: parcial');
    fixture.componentRef.setInput('bubbleMark', '½');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const bubble = host.querySelector('.bubble');
    expect(bubble?.getAttribute('role')).toBe('img');
    expect(bubble?.getAttribute('aria-label')).toBe('Pregunta 1: parcial');
    expect(bubble?.classList.contains('partial')).toBe(true);
    expect(host.querySelector('.sprite')?.getAttribute('style')).toContain('sprite.png');
  });
});
