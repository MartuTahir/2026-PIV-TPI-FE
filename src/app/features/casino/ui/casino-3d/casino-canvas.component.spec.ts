import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { CasinoCanvasComponent } from './casino-canvas.component';
import type { CasinoStage } from './casino-stage';

@Component({
  imports: [CasinoCanvasComponent],
  template: `
    <app-casino-canvas (ready)="onReady($event)" (unavailable)="onUnavailable()" />
  `,
})
class HostComponent {
  readonly stages = signal<CasinoStage[]>([]);
  readonly unavailableCount = signal(0);

  onReady(stage: CasinoStage): void {
    this.stages.update(list => [...list, stage]);
  }

  onUnavailable(): void {
    this.unavailableCount.update(n => n + 1);
  }
}

describe('CasinoCanvasComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let hostEl: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    hostEl = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('keeps its canvas decorative with aria-hidden="true"', () => {
    const canvas = hostEl.querySelector('canvas');
    expect(canvas).not.toBeNull();
    expect(canvas?.getAttribute('aria-hidden')).toBe('true');
  });

  it('emits unavailable() when WebGL is missing in jsdom', () => {
    expect(fixture.componentInstance.unavailableCount()).toBe(1);
    expect(fixture.componentInstance.stages()).toEqual([]);
    expect(hostEl.querySelector('.casino-canvas-host')?.classList).toContain('is-unavailable');
  });

  it('destroys cleanly without throwing', () => {
    expect(() => fixture.destroy()).not.toThrow();
  });
});
