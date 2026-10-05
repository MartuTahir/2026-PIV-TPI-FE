import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { computed, signal } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { World3dPageComponent } from './world-3d-page.component';
import { InventoryDataPort } from '../../data-access/inventory/inventory-data.port';
import { InventoryApiError } from '../../data-access/inventory/inventory-error';
import type { InventoryView } from '../../data-access/inventory/inventory.models';
import { inventorySeed } from '../../data-access/mocks/inventory.seed';
import { COURSE_SEED_ID } from '../../data-access/mocks/seed';
import { AuthService } from '../../../../core/auth/auth.service';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { RoadmapRoleService } from '../../data-access/session/roadmap-role.service';

describe('World3dPageComponent', () => {
  /** Records every call so a test can prove when the port was and was not touched. */
  class SpyInventoryPort extends InventoryDataPort {
    calls: string[] = [];
    response: Observable<InventoryView> = of(seedView());

    getInventory(courseId: string): Observable<InventoryView> {
      this.calls.push(courseId);
      return this.response;
    }
  }

  function seedView(over: Partial<InventoryView> = {}): InventoryView {
    return { ...inventorySeed(COURSE_SEED_ID, 'student-1'), ...over };
  }

  /**
   * The page owns a lot of collaborators (store, challenges, ranking, iframe messaging), so
   * they are all stubbed. Only the inventory is under test here.
   */
  async function openPage(
    role: string,
    port: SpyInventoryPort,
    previewRole = 'STUDENT',
  ): Promise<ComponentFixture<World3dPageComponent>> {
    await TestBed.configureTestingModule({
      imports: [World3dPageComponent],
      providers: [
        provideRouter([]),
        { provide: InventoryDataPort, useValue: port },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ id: 'student-1', role }),
            roles: computed(() => role),
          },
        },
        // The page reads its course from the store, which is the route's own instance.
        {
          provide: RoadmapStore,
          useValue: {
            courseCohortId: signal(COURSE_SEED_ID),
            progress: signal(null),
            roadmap: signal(null),
            sections: signal([]),
            open: vi.fn(),
            initFromRoute: vi.fn(),
          },
        },
        {
          provide: RoadmapRoleService,
          useValue: {
            role: signal(previewRole),
            canSwitch: computed(() => role !== 'student'),
            enterAs: vi.fn(),
            leavePreview: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(World3dPageComponent);
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
    return fixture;
  }

  function html(fixture: ComponentFixture<World3dPageComponent>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function toggleHost(fixture: ComponentFixture<World3dPageComponent>): HTMLElement {
    const host = html(fixture).querySelector<HTMLElement>(
      'generic-button[aria-controls="inventory-panel"]',
    );
    expect(host).toBeTruthy();
    return host!;
  }

  function toggleOf(fixture: ComponentFixture<World3dPageComponent>): HTMLButtonElement {
    const button = toggleHost(fixture).querySelector('button');
    expect(button).toBeTruthy();
    return button!;
  }

  async function openPanel(
    fixture: ComponentFixture<World3dPageComponent>,
  ): Promise<ComponentFixture<World3dPageComponent>> {
    toggleOf(fixture).click();
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<World3dPageComponent>): string {
    return html(fixture).textContent ?? '';
  }

  function retryOf(fixture: ComponentFixture<World3dPageComponent>): HTMLButtonElement | null {
    return (
      Array.from(html(fixture).querySelectorAll('button')).find(b =>
        b.textContent?.includes('Reintentar'),
      ) ?? null
    );
  }

  it('reads the inventory once on entry for a student session', async () => {
    const port = new SpyInventoryPort();
    await openPage('student', port);

    expect(port.calls).toEqual([COURSE_SEED_ID]);
  });

  it('renders the HUD with the student’s lives and items', async () => {
    const port = new SpyInventoryPort();
    const fixture = await openPage('student', port);
    await openPanel(fixture);

    expect(html(fixture).querySelector('app-inventory-hud')).toBeTruthy();
    expect(text(fixture)).toContain('MI INVENTARIO');
    expect(text(fixture)).toContain('3 de 3 vidas');
  });

  it('shows the empty state when the student owns nothing', async () => {
    const port = new SpyInventoryPort();
    port.response = of(seedView({ items: [] }));
    const fixture = await openPage('student', port);
    await openPanel(fixture);

    expect(html(fixture).querySelector('generic-empty-state')).toBeTruthy();
    expect(text(fixture)).toContain('Todavía no tenés ítems');
  });

  it('marks the bar as out of date and shows the notice when the reading is stale', async () => {
    const port = new SpyInventoryPort();
    port.response = of(seedView({ stale: true, notice: 'Accounting no respondió' }));
    const fixture = await openPage('student', port);
    await openPanel(fixture);

    // The mark is text in the toggle, not only a colour.
    expect(toggleOf(fixture).textContent).toContain('desactualizado');
    expect(text(fixture)).toContain('Datos desactualizados');
    expect(text(fixture)).toContain('Accounting no respondió');
  });

  it('offers no retry on 403, because retrying cannot enrol the student', async () => {
    const port = new SpyInventoryPort();
    port.response = throwError(() => new InventoryApiError('no inscripto', 403, 'not-enrolled'));
    const fixture = await openPage('student', port);
    await openPanel(fixture);

    expect(text(fixture)).toContain('No estás inscripto en este curso');
    expect(retryOf(fixture)).toBeNull();
  });

  it('offers a retry on 503 and re-reads when it is pressed', async () => {
    const port = new SpyInventoryPort();
    port.response = throwError(() => new InventoryApiError('sin inventario', 503, 'unavailable'));
    const fixture = await openPage('student', port);
    await openPanel(fixture);

    expect(text(fixture)).toContain('Inventario no disponible');
    const retry = retryOf(fixture);
    expect(retry).toBeTruthy();

    port.response = of(seedView());
    retry!.click();
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(port.calls.length).toBe(2);
    expect(html(fixture).querySelector('app-inventory-hud')).toBeTruthy();
  });

  it('never calls the port for a teacher session', async () => {
    const port = new SpyInventoryPort();
    const fixture = await openPage('teacher', port);

    expect(port.calls).toEqual([]);
    expect(
      html(fixture).querySelector('generic-button[aria-controls="inventory-panel"]'),
    ).toBeNull();
    expect(html(fixture).querySelector('app-inventory-hud')).toBeNull();
  });

  it('never calls the port for an admin session either', async () => {
    const port = new SpyInventoryPort();
    const fixture = await openPage('admin', port);

    expect(port.calls).toEqual([]);
    expect(
      html(fixture).querySelector('generic-button[aria-controls="inventory-panel"]'),
    ).toBeNull();
  });

  it('ignores the teacher preview: a teacher looking at the student view calls nothing', async () => {
    // The session is a teacher, but `RoadmapRoleService` is previewing STUDENT.
    const port = new SpyInventoryPort();
    const fixture = await openPage('teacher', port, 'STUDENT');

    expect(port.calls).toEqual([]);
    expect(
      html(fixture).querySelector('generic-button[aria-controls="inventory-panel"]'),
    ).toBeNull();
  });

  it('keeps the world alive when the inventory fails', async () => {
    const port = new SpyInventoryPort();
    port.response = throwError(() => new Error('boom'));
    const fixture = await openPage('student', port);
    await openPanel(fixture);

    // The world still renders its frame and its bar, and the failure stays inside the panel.
    expect(html(fixture).querySelector('iframe')).toBeTruthy();
    expect(html(fixture).querySelector('.role-actions')).toBeTruthy();
    expect(text(fixture)).toContain('No se pudo cargar el inventario');
  });

  it('starts closed and toggles the panel, keeping aria-expanded in step', async () => {
    const port = new SpyInventoryPort();
    const fixture = await openPage('student', port);

    expect(toggleHost(fixture).getAttribute('aria-expanded')).toBe('false');
    expect(html(fixture).querySelector('app-inventory-hud')).toBeNull();

    await openPanel(fixture);
    expect(toggleHost(fixture).getAttribute('aria-expanded')).toBe('true');
    expect(html(fixture).querySelector('app-inventory-hud')).toBeTruthy();

    toggleOf(fixture).click();
    fixture.detectChanges();
    expect(toggleHost(fixture).getAttribute('aria-expanded')).toBe('false');
    expect(html(fixture).querySelector('app-inventory-hud')).toBeNull();
  });

  it('closes the panel with Escape and hands the focus back to its toggle', async () => {
    const port = new SpyInventoryPort();
    port.response = throwError(() => new InventoryApiError('sin inventario', 503, 'unavailable'));
    const fixture = await openPage('student', port);
    await openPanel(fixture);

    // Focus is inside the panel, on the retry button.
    const retry = retryOf(fixture);
    expect(retry).toBeTruthy();
    retry!.focus();
    expect(document.activeElement).toBe(retry);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(html(fixture).querySelector('app-inventory-hud')).toBeNull();
    // Focus goes back to the toggle, never into the world.
    expect(document.activeElement).toBe(toggleOf(fixture));
  });

  it('leaves the focus untouched on Escape when the panel does not own it', async () => {
    const port = new SpyInventoryPort();
    const fixture = await openPage('student', port);
    await openPanel(fixture);

    // Focus is still on the toggle itself, outside the panel.
    const toggle = toggleOf(fixture);
    toggle.focus();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(html(fixture).querySelector('app-inventory-hud')).toBeNull();
    expect(document.activeElement).toBe(toggle);
  });
});
