import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { World3dPageComponent } from './world-3d-page.component';
import { provideSessionRole } from '../../data-access/session/roadmap-role.testing';
import { InventoryDataPort } from '../../data-access/inventory/inventory-data.port';

describe('Secure first steps bridge', () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => localStorage.clear());

  async function setup(role: 'student' | 'teacher' = 'student'): Promise<{
    fixture: ComponentFixture<World3dPageComponent>;
    root: HTMLElement;
    message: (data: unknown, source?: MessageEventSource | null, origin?: string) => void;
    snapshot: {
      type: string;
      ready: boolean;
      busy: boolean;
      zone: string;
      destinations: {
        unitId: string;
        activityId: string;
        unitName: string;
        activityName: string;
        completed: boolean;
      }[];
    };
  }> {
    await TestBed.configureTestingModule({
      imports: [World3dPageComponent],
      providers: [
        provideRouter([]),
        provideSessionRole(role),
        { provide: InventoryDataPort, useValue: { getInventory: vi.fn() } },
        {
          provide: RoadmapStore,
          useValue: {
            progress: signal(null),
            sections: signal([]),
            sectionById: (): undefined => undefined,
            courseCohortId: signal('curso-1'),
            open: vi.fn(),
          },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(World3dPageComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const frame = root.querySelector('iframe')!;
    const message = (
      data: unknown,
      source: MessageEventSource | null = frame.contentWindow,
      origin = location.origin,
    ): void => {
      window.dispatchEvent(new MessageEvent('message', { source, origin, data }));
      fixture.detectChanges();
    };
    const snapshot = {
      type: 'tutorialScene',
      ready: true,
      busy: false,
      zone: 'city',
      destinations: [
        {
          unitId: 'u1',
          activityId: 'a1',
          unitName: 'Unidad',
          activityName: 'Desafío',
          completed: false,
        },
      ],
    };
    return { fixture, root, message, snapshot };
  }

  it('ignores other windows, other origins and malformed snapshots', async () => {
    const { root, message, snapshot } = await setup();
    message(snapshot, window);
    expect(root.querySelector('app-tutorial-card')).toBeNull();
    message(snapshot, null, 'https://untrusted.example');
    expect(root.querySelector('app-tutorial-card')).toBeNull();
    message({ ...snapshot, destinations: [null] });
    expect(root.querySelector('app-tutorial-card')).toBeNull();
    message(snapshot);
    expect(root.querySelector('app-tutorial-card')?.textContent).toContain('Probá moverte');
  });

  it('hides the card during customization and remembers the step on return', async () => {
    const { root, message, snapshot } = await setup();
    message(snapshot);
    message({ type: 'tutorialMoved', attempt: 0 });
    expect(root.querySelector('app-tutorial-card')?.textContent).toContain('Entrá a una unidad');
    message({ ...snapshot, busy: true });
    expect(root.querySelector('app-tutorial-card')).toBeNull();
    message(snapshot);
    expect(root.querySelector('app-tutorial-card')?.textContent).toContain('Entrá a una unidad');
  });

  it('does not start automatically for the teacher', async () => {
    const { root, message, snapshot } = await setup('teacher');
    message(snapshot);
    expect(root.querySelector('app-tutorial-card')).toBeNull();
    expect(root.querySelector('.tutorial-help')).toBeNull();
  });

  it('navigates to the hexagon map on receiving openUnitPlay', async () => {
    const { message } = await setup();
    const router = TestBed.inject(Router);
    const spy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    message({ type: 'openUnitPlay', unitId: 'u1' });
    // The course of the open roadmap (phase 4b), not a legacy subject.
    expect(spy).toHaveBeenCalledWith(['/roadmap/play', 'curso-1', 'u1']);
  });
});
