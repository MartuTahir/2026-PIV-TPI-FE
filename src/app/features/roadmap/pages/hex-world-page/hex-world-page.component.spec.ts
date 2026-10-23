import { Injectable, Type, computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { Observable, Subject, delayWhen, map, of, throwError } from 'rxjs';
import { HexWorldPageComponent } from './hex-world-page.component';
import type {
  AttachmentMarker,
  ModulePlaced,
  NpcSpot,
  WorldLayout,
} from '../../domain/world-gen/world-gen';
import { World3dService } from '../../engine/world-3d.service';
import { CourseMentorService } from '../../data-access/mentor/course-mentor.service';
import { DEFAULT_MENTOR_LOOK } from '../../domain/npc/mentor-look';
import { DungeonShop3dService } from '../../engine/dungeon-shop-3d.service';
import { ShopInteriorComponent } from '../../ui/shop-interior/shop-interior.component';
import { ToastService } from '../../../../core/services/toast.service';
import { AvatarModularService } from '../../engine/avatar-modular.service';
import { COURSE_SEED_ID, roadmapSeed } from '../../data-access/mocks/seed';
import type { NodeDetail, NodeMaterial, Roadmap } from '../../data-access/roadmap/roadmap.models';
import { ChallengeAttemptService } from '../../data-access/challenge-attempt/challenge-attempt.service';
import { NodeFeedbackService } from '../../data-access/challenge-attempt/node-feedback.service';
import { PracticalLaunchHandoff } from '../../../challenges/practical-challenges/data-access/practical-launch-handoff';
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import { InMemoryRoadmapAdapter } from '../../data-access/roadmap/in-memory-roadmap.adapter';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { InventoryDataPort } from '../../data-access/inventory/inventory-data.port';
import { InventoryApiError } from '../../data-access/inventory/inventory-error';
import type { InventoryView } from '../../data-access/inventory/inventory.models';
import { inventorySeed } from '../../data-access/mocks/inventory.seed';
import { AuthService } from '../../../../core/auth/auth.service';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

/**
 * Port for the specs that exercise the world and not the inventory: it answers with a seeded
 * student reading so the resource settles and the world renders exactly as it did before
 * T-40.3 added it to the page.
 */
class NoopInventoryPort extends InventoryDataPort {
  getInventory(): Observable<InventoryView> {
    return of(inventorySeed(COURSE_SEED_ID, 'student-1'));
  }
}

/**
 * Engine double shared by the inventory specs. It has to answer `toggleView`, because the page
 * copies the engine's own camera cycle, and the reading calls, because opening the Market
 * finishes the reading in progress.
 */
function worldStub(): Record<string, ReturnType<typeof vi.fn>> {
  return {
    init: vi.fn().mockResolvedValue(undefined),
    applyTheme: vi.fn(),
    setEffectsEnabled: vi.fn(),
    setGuideNode: vi.fn(),
    refreshVisibility: vi.fn(),
    toggleView: vi.fn().mockReturnValue('first' as const),
    setView: vi.fn().mockImplementation((v: unknown) => v),
    characterPose: vi.fn().mockReturnValue(null),
    placeCharacter: vi.fn().mockReturnValue(true),
    startReading: vi.fn(),
    finishReading: vi.fn(),
    destroy: vi.fn(),
    dispose: vi.fn(),
  };
}

/** Lets the page finish finding its section, which waits for the data port. */
async function settle(): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 0));
}

/** Root element of a rendered page. */
function html(fixture: ComponentFixture<HexWorldPageComponent>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

async function mountWorldForFeedback(): Promise<ComponentFixture<HexWorldPageComponent>> {
  const mockWorld3d = {
    init: vi.fn().mockResolvedValue(undefined),
    setView: vi.fn(),
    applyTheme: vi.fn(),
    setEffectsEnabled: vi.fn(),
    refreshVisibility: vi.fn(),
    finishDialogue: vi.fn(),
    destroy: vi.fn(),
    dispose: vi.fn(),
  };
  await TestBed.configureTestingModule({
    imports: [HexWorldPageComponent],
    providers: [
      provideSpanishI18n(),
      provideRouter([]),
      { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
      { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
      {
        provide: AuthService,
        useValue: {
          currentUser: signal({ id: 'student-1', role: 'student' }),
          roles: computed(() => 'student'),
        },
      },
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: {
            queryParamMap: { get: (): string | null => null },
            paramMap: {
              get: (key: string): string | null =>
                key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'u1' : null,
            },
          },
        },
      },
    ],
  })
    .overrideComponent(HexWorldPageComponent, {
      set: { providers: [{ provide: World3dService, useValue: mockWorld3d }] },
    })
    .compileComponents();
  const fixture = TestBed.createComponent(HexWorldPageComponent);
  fixture.detectChanges();
  if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(0);
  else await settle();
  fixture.detectChanges();
  return fixture;
}

describe('PlayComponent', () => {
  // The world only needs the avatar lookup to resolve; the global avatar itself is covered by
  // `avatar-modular-save.spec.ts` and the harbor specs.
  const avatarStub = {
    load: vi.fn().mockResolvedValue(undefined),
    read: vi.fn().mockReturnValue(null),
    buildAvatar: vi.fn().mockResolvedValue('Knight'),
  };

  // The HUD renders the level through the t pipe (HU-38).
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideSpanishI18n(), { provide: AvatarModularService, useValue: avatarStub }],
    }),
  );

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  async function mountStudentWorld(init: () => Promise<void>): Promise<{
    fixture: ComponentFixture<HexWorldPageComponent>;
    init: MockInstance;
  }> {
    const mockWorld3d = {
      init: vi.fn(init),
      setView: vi.fn(),
      applyTheme: vi.fn(),
      setEffectsEnabled: vi.fn(),
      refreshVisibility: vi.fn(),
      destroy: vi.fn(),
      dispose: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [HexWorldPageComponent],
      providers: [
        provideRouter([]),
        { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ id: 'student-1', role: 'student' }),
            roles: computed(() => 'student'),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: { get: (): string | null => null },
              paramMap: {
                get: (key: string): string | null =>
                  key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'u1' : null,
              },
            },
          },
        },
      ],
    })
      .overrideComponent(HexWorldPageComponent, {
        set: {
          providers: [{ provide: World3dService, useValue: mockWorld3d }],
        },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(HexWorldPageComponent);
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    return { fixture, init: mockWorld3d.init };
  }

  it('resolves section by ID and configures the biome and title without missing values', async () => {
    const { fixture, init } = await mountStudentWorld(() => Promise.resolve());

    const comp = fixture.componentInstance;
    expect(comp.missing()).toBe(false);
    expect(comp.title()).toContain('Fundamentos');
    expect(init).toHaveBeenCalled();
  });

  it('shows a skeleton, announced as a status, while the world loads', async () => {
    const { fixture } = await mountStudentWorld(() => new Promise<void>(() => undefined));
    const el = fixture.nativeElement as HTMLElement;

    const status = el.querySelector('.hex-overlay [role="status"][aria-busy="true"]');
    expect(status?.querySelector('generic-skeleton')).not.toBeNull();
    expect(status?.textContent?.trim()).toBe('Cargando…');
    expect(el.querySelector('generic-spinner')).toBeNull();
  });

  it('never shows the loader error to the user and offers to retry', async () => {
    const { fixture } = await mountStudentWorld(() =>
      Promise.reject(new Error('WebGL: shader compilation failed at 0x1f')),
    );

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Volvé a intentarlo en unos instantes.');
    expect(text).not.toContain('WebGL');
    expect(text).toContain('Reintentar');
  });

  it('says that the challenge is opening while the attempt service is busy', async () => {
    const mockWorld3d = {
      init: vi.fn().mockResolvedValue(undefined),
      applyTheme: vi.fn(),
      setEffectsEnabled: vi.fn(),
      refreshVisibility: vi.fn(),
      destroy: vi.fn(),
      dispose: vi.fn(),
    };
    const opening = signal(false);

    await TestBed.configureTestingModule({
      imports: [HexWorldPageComponent],
      providers: [
        provideRouter([]),
        { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        {
          provide: ChallengeAttemptService,
          useValue: { opening, open: vi.fn(), isLocked: (): boolean => opening() },
        },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ id: 'student-1', role: 'student' }),
            roles: computed(() => 'student'),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: { get: (): string | null => null },
              paramMap: {
                get: (key: string): string | null =>
                  key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'u1' : null,
              },
            },
          },
        },
      ],
    })
      .overrideComponent(HexWorldPageComponent, {
        set: { providers: [{ provide: World3dService, useValue: mockWorld3d }] },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(HexWorldPageComponent);
    fixture.detectChanges();
    await settle();
    expect(html(fixture).querySelector('[data-testid="challenge-opening"]')).toBeNull();

    opening.set(true);
    fixture.detectChanges();

    const status = html(fixture).querySelector('[data-testid="challenge-opening"]');
    expect(status?.getAttribute('role')).toBe('status');
    expect(status?.textContent).toContain('Abriendo el desafío');
  });

  describe('tower action while an attempt is being created', () => {
    const intentos = (req: { url: string }): boolean => req.url.endsWith('/intentos');
    const eligibility = {
      data: { eligible: true, reason: null, challengeId: null, attemptType: 'NORMAL' },
      success: true,
      timestamp: '2026-10-21T00:00:00Z',
    };

    async function renderWithRealAttempts(): Promise<{
      fixture: ComponentFixture<HexWorldPageComponent>;
      navigate: MockInstance;
      http: HttpTestingController;
    }> {
      await TestBed.configureTestingModule({
        imports: [HexWorldPageComponent],
        providers: [
          provideRouter([]),
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
          { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
          {
            provide: AuthService,
            useValue: {
              currentUser: signal({ id: 'student-1', role: 'student' }),
              roles: computed(() => 'student'),
            },
          },
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                queryParamMap: { get: (): string | null => null },
                paramMap: {
                  get: (key: string): string | null =>
                    key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'u1-fundamentals' : null,
                },
              },
            },
          },
        ],
      })
        .overrideComponent(HexWorldPageComponent, {
          set: { providers: [{ provide: World3dService, useValue: worldStub() }] },
        })
        .compileComponents();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const fixture = TestBed.createComponent(HexWorldPageComponent);
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
      return { fixture, navigate, http: TestBed.inject(HttpTestingController) };
    }

    /** The native button of the tower action, the one a student actually clicks. */
    function towerButton(fixture: ComponentFixture<HexWorldPageComponent>): HTMLButtonElement {
      const button = html(fixture).querySelector<HTMLButtonElement>(
        'aside.hud-panel-center generic-button button',
      );
      expect(button).not.toBeNull();
      return button!;
    }

    it('re-enters the pending attempt from the rendered button and never repeats the Motor call', async () => {
      const { fixture, navigate, http } = await renderWithRealAttempts();
      const comp = fixture.componentInstance;
      comp.nearTower.set(comp.currentLayout()!.modules.find(m => m.moduleId === 'u1-a3')!);
      fixture.detectChanges();

      towerButton(fixture).click();
      expect(navigate).toHaveBeenCalledTimes(1);
      http.expectOne(req => req.url.endsWith('/eligibility')).flush(eligibility);
      expect(http.match(intentos)).toHaveLength(1);

      // The preparing screen is up: the control waits, a click is not a second attempt.
      fixture.detectChanges();
      expect(towerButton(fixture).disabled).toBe(true);

      // The student leaves the screen while the Motor is still creating the attempt.
      TestBed.inject(PracticalLaunchHandoff).leave();
      fixture.detectChanges();
      expect(towerButton(fixture).disabled).toBe(false);

      navigate.mockClear();
      towerButton(fixture).click();

      // reattach() ran: the click went back to the preparing screen, with no second Motor POST.
      expect(navigate).toHaveBeenCalledTimes(1);
      expect(navigate.mock.calls[0][0]).toEqual([
        '/challenges/practical/launch',
        expect.any(String),
      ]);
      http.expectNone(intentos);
      http.expectNone(req => req.url.endsWith('/eligibility'));
    });

    it('keeps another tower disabled while a different node is being created', async () => {
      const { fixture, http } = await renderWithRealAttempts();
      const comp = fixture.componentInstance;
      const layout = comp.currentLayout()!;
      comp.nearTower.set(layout.modules.find(m => m.moduleId === 'u1-a3')!);
      fixture.detectChanges();
      towerButton(fixture).click();
      http.expectOne(req => req.url.endsWith('/eligibility'));
      TestBed.inject(PracticalLaunchHandoff).leave();

      const other = layout.modules.find(m => m.moduleId === 'u1-a4');
      expect(other).toBeDefined();
      comp.nearTower.set(other!);
      fixture.detectChanges();

      expect(towerButton(fixture).disabled).toBe(true);
    });
  });

  it('refreshes progress when the world opens, so returning from an attempt updates the island', async () => {
    const mockWorld3d = {
      init: vi.fn().mockResolvedValue(undefined),
      setView: vi.fn(),
      applyTheme: vi.fn(),
      setEffectsEnabled: vi.fn(),
      refreshVisibility: vi.fn(),
      destroy: vi.fn(),
      dispose: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [HexWorldPageComponent],
      providers: [
        provideRouter([]),
        { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ id: 'student-1', role: 'student' }),
            roles: computed(() => 'student'),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: { get: (): string | null => null },
              paramMap: {
                get: (key: string): string | null =>
                  key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'u1' : null,
              },
            },
          },
        },
      ],
    })
      .overrideComponent(HexWorldPageComponent, {
        set: {
          providers: [{ provide: World3dService, useValue: mockWorld3d }],
        },
      })
      .compileComponents();

    const refresh = vi.spyOn(TestBed.inject(RoadmapStore), 'refreshProgress');
    const fixture = TestBed.createComponent(HexWorldPageComponent);
    fixture.detectChanges();
    await settle();

    expect(refresh).toHaveBeenCalled();
  });

  it('forces the biome from ?biome= (preview while the backend does not store it, D4)', async () => {
    const mockWorld3d = {
      init: vi.fn().mockResolvedValue(undefined),
      setView: vi.fn(),
      applyTheme: vi.fn(),
      setEffectsEnabled: vi.fn(),
      refreshVisibility: vi.fn(),
      destroy: vi.fn(),
      dispose: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [HexWorldPageComponent],
      providers: [
        provideRouter([]),
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: {
                get: (key: string): string | null => (key === 'biome' ? 'space' : null),
              },
              paramMap: {
                get: (key: string): string | null =>
                  key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'u1' : null,
              },
            },
          },
        },
      ],
    })
      .overrideComponent(HexWorldPageComponent, {
        set: {
          providers: [{ provide: World3dService, useValue: mockWorld3d }],
        },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(HexWorldPageComponent);
    fixture.detectChanges();
    await settle();

    const comp = fixture.componentInstance;
    expect(comp.currentBiome()).toBe('space');
    expect(comp.biomeEmoji()).toBe('🚀');
    expect(mockWorld3d.init).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ biome: 'space' }),
      expect.anything(),
      expect.anything(),
      expect.anything(),
    );
  });

  it('rebuilds the world when the biome input changes (component input binding)', async () => {
    const mockWorld3d = {
      init: vi.fn().mockResolvedValue(undefined),
      setView: vi.fn(),
      applyTheme: vi.fn(),
      setEffectsEnabled: vi.fn(),
      refreshVisibility: vi.fn(),
      destroy: vi.fn(),
      dispose: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [HexWorldPageComponent],
      providers: [
        provideRouter([]),
        { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ id: 'student-1', role: 'student' }),
            roles: computed(() => 'student'),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: { get: (): string | null => null },
              paramMap: {
                get: (key: string): string | null =>
                  key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'u1' : null,
              },
            },
          },
        },
      ],
    })
      .overrideComponent(HexWorldPageComponent, {
        set: { providers: [{ provide: World3dService, useValue: mockWorld3d }] },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(HexWorldPageComponent);
    fixture.detectChanges();
    await settle();
    expect(mockWorld3d.init).toHaveBeenCalledTimes(1);

    // A new biome (e.g. the teacher changed it, or `?biome=` preview) rebuilds the island once.
    fixture.componentRef.setInput('biome', 'lava');
    fixture.detectChanges();
    await settle();

    expect(mockWorld3d.destroy).toHaveBeenCalledTimes(1);
    expect(mockWorld3d.init).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.currentBiome()).toBe('lava');
  });

  it('uses the name and look the course gave its guide, in every biome (T-69.2)', async () => {
    const mockWorld3d = {
      init: vi.fn().mockResolvedValue(undefined),
      setView: vi.fn(),
      applyTheme: vi.fn(),
      setEffectsEnabled: vi.fn(),
      refreshVisibility: vi.fn(),
      destroy: vi.fn(),
      dispose: vi.fn(),
      startDialogue: vi.fn(),
      finishDialogue: vi.fn(),
      npcReact: vi.fn(),
      startReading: vi.fn(),
      finishReading: vi.fn(),
      startCelebration: vi.fn(),
    };
    const look = { ...DEFAULT_MENTOR_LOOK, hair: 'bald' as const };
    const mentors = { mentorOf: vi.fn().mockResolvedValue({ name: 'Marta', look }) };

    await TestBed.configureTestingModule({
      imports: [HexWorldPageComponent],
      providers: [
        provideRouter([]),
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
        { provide: CourseMentorService, useValue: mentors },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: {
                get: (key: string): string | null => (key === 'biome' ? 'pirate' : null),
              },
              paramMap: {
                get: (key: string): string | null =>
                  key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'u1' : null,
              },
            },
          },
        },
      ],
    })
      .overrideComponent(HexWorldPageComponent, {
        set: {
          providers: [{ provide: World3dService, useValue: mockWorld3d }],
        },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(HexWorldPageComponent);
    fixture.detectChanges();
    await settle();
    const el = fixture.nativeElement as HTMLElement;
    const layout = mockWorld3d.init.mock.calls[0][1] as WorldLayout;
    const callbacks = mockWorld3d.init.mock.calls[0][3] as {
      onNearNpc: (npc: NpcSpot | null) => void;
    };
    const librarian = layout.npcs.find(n => n.role === 'librarian')!;

    expect(mentors.mentorOf).toHaveBeenCalledWith(COURSE_SEED_ID);
    // The 3D engine gets the chosen look, also on the pirate island (no captain any more)
    expect(layout.mentorLook).toEqual(look);
    expect(librarian.character.displayName).toBe('Marta');

    mockWorld3d.startDialogue.mockReturnValue(librarian);
    callbacks.onNearNpc(librarian);
    fixture.detectChanges();
    expect(el.querySelector('.npc-prompt')?.textContent).toContain('Marta');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'e' }));
    fixture.detectChanges();
    expect(el.querySelector('.npc-dialogue-name')?.textContent).toContain('Marta');
    el.querySelector<HTMLButtonElement>('.npc-dialogue-body')!.click();
    fixture.detectChanges();
    expect(el.querySelector('.npc-dialogue-text')?.textContent).toContain('Soy Marta');
  });

  it('space: the librarian talk works with the keyboard only (T-69.1)', async () => {
    const mockWorld3d = {
      init: vi.fn().mockResolvedValue(undefined),
      setView: vi.fn(),
      applyTheme: vi.fn(),
      setEffectsEnabled: vi.fn(),
      refreshVisibility: vi.fn(),
      destroy: vi.fn(),
      dispose: vi.fn(),
      startDialogue: vi.fn(),
      finishDialogue: vi.fn(),
      npcReact: vi.fn(),
      startReading: vi.fn(),
      finishReading: vi.fn(),
      startCelebration: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [HexWorldPageComponent],
      providers: [
        provideRouter([]),
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: {
                get: (key: string): string | null => (key === 'biome' ? 'space' : null),
              },
              paramMap: {
                get: (key: string): string | null =>
                  key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'u1' : null,
              },
            },
          },
        },
      ],
    })
      .overrideComponent(HexWorldPageComponent, {
        set: {
          providers: [{ provide: World3dService, useValue: mockWorld3d }],
        },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(HexWorldPageComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await settle();
    const el = fixture.nativeElement as HTMLElement;
    const layout = mockWorld3d.init.mock.calls[0][1] as WorldLayout;
    const callbacks = mockWorld3d.init.mock.calls[0][3] as {
      onNearNpc: (npc: NpcSpot | null) => void;
    };
    const librarian = layout.npcs.find(n => n.role === 'librarian')!;
    mockWorld3d.startDialogue.mockReturnValue(librarian);
    const openChallenge = vi.spyOn(component, 'openChallenge').mockImplementation(() => undefined);
    const text = (): string => el.querySelector('.npc-dialogue-text')?.textContent?.trim() ?? '';
    const options = (): HTMLButtonElement[] => [
      ...el.querySelectorAll<HTMLButtonElement>('.npc-dialogue-options button'),
    ];
    const press = (key: string, target: EventTarget = document): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      fixture.detectChanges();
      return event;
    };

    // E opens the talk; Enter does not: it only continues a talk that is already open
    callbacks.onNearNpc(librarian);
    fixture.detectChanges();
    press('Enter');
    expect(el.querySelector('app-npc-dialogue')).toBeNull();
    press('e');
    expect(el.querySelector('app-npc-dialogue')).not.toBeNull();
    await fixture.whenStable();
    const box = el.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(document.activeElement).toBe(box);

    // Enter shows the whole line, then "Seguir" moves on to the next one
    const first = (press('Enter'), text());
    expect(options().some(b => b.textContent?.includes('Seguir'))).toBe(true);
    press('Enter');
    expect(text()).not.toBe(first);

    // No key along the way opened the shop or the challenge; Escape leaves the talk
    expect(component.inShop()).toBe(false);
    expect(openChallenge).not.toHaveBeenCalled();
    press('Escape');
    expect(mockWorld3d.finishDialogue).toHaveBeenCalled();
    expect(el.querySelector('app-npc-dialogue')).toBeNull();
  });

  it('resolves section by numeric index if the id is not an exact id', async () => {
    const mockWorld3d = {
      init: vi.fn().mockResolvedValue(undefined),
      setView: vi.fn(),
      applyTheme: vi.fn(),
      setEffectsEnabled: vi.fn(),
      refreshVisibility: vi.fn(),
      destroy: vi.fn(),
      dispose: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [HexWorldPageComponent],
      providers: [
        provideRouter([]),
        { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ id: 'student-1', role: 'student' }),
            roles: computed(() => 'student'),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: { get: (): string | null => null },
              paramMap: {
                get: (key: string): string | null =>
                  key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'unidad-2' : null,
              },
            },
          },
        },
      ],
    })
      .overrideComponent(HexWorldPageComponent, {
        set: {
          providers: [{ provide: World3dService, useValue: mockWorld3d }],
        },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(HexWorldPageComponent);
    fixture.detectChanges();
    await settle();

    const comp = fixture.componentInstance;
    expect(comp.missing()).toBe(false);
    expect(comp.title()).toMatch(/control/i);
    expect(mockWorld3d.init).toHaveBeenCalled();
  });

  it('plays a section of a course created in the node model (not in the legacy model)', async () => {
    const mockWorld3d = {
      init: vi.fn().mockResolvedValue(undefined),
      setView: vi.fn(),
      applyTheme: vi.fn(),
      setEffectsEnabled: vi.fn(),
      refreshVisibility: vi.fn(),
      destroy: vi.fn(),
      dispose: vi.fn(),
    };
    let courseId = '';
    let sectionId = '';

    await TestBed.configureTestingModule({
      imports: [HexWorldPageComponent],
      providers: [
        provideRouter([]),
        { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ id: 'student-1', role: 'student' }),
            roles: computed(() => 'student'),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: { get: (): string | null => null },
              paramMap: {
                get: (key: string): string | null =>
                  key === 'id' ? courseId : key === 'sectionId' ? sectionId : null,
              },
            },
          },
        },
      ],
    })
      .overrideComponent(HexWorldPageComponent, {
        set: {
          providers: [{ provide: World3dService, useValue: mockWorld3d }],
        },
      })
      .compileComponents();
    const port = TestBed.inject(RoadmapDataPort);
    port.createCourse('Álgebra').subscribe(c => (courseId = c.courseCohortId));
    port
      .addSection(courseId, { name: 'Matrices', xpThreshold: 0 })
      .subscribe(s => (sectionId = s.id));

    const fixture = TestBed.createComponent(HexWorldPageComponent);
    fixture.detectChanges();
    await settle();

    const comp = fixture.componentInstance;
    expect(comp.missing()).toBe(false);
    expect(comp.title()).toBe('Matrices');
    expect(comp.aid()).toBe(courseId);
    expect(mockWorld3d.init).toHaveBeenCalled();
  });

  it('the way back from the world points to My courses, not to the 3D city', async () => {
    const mockWorld3d = {
      init: vi.fn().mockResolvedValue(undefined),
      setView: vi.fn(),
      applyTheme: vi.fn(),
      setEffectsEnabled: vi.fn(),
      refreshVisibility: vi.fn(),
      destroy: vi.fn(),
      dispose: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [HexWorldPageComponent],
      providers: [
        provideRouter([]),
        { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ id: 'student-1', role: 'student' }),
            roles: computed(() => 'student'),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: { get: (): string | null => null },
              paramMap: {
                get: (key: string): string | null =>
                  key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'u1-fundamentals' : null,
              },
            },
          },
        },
      ],
    })
      .overrideComponent(HexWorldPageComponent, {
        set: {
          providers: [{ provide: World3dService, useValue: mockWorld3d }],
        },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(HexWorldPageComponent);
    fixture.detectChanges();

    const html = fixture.nativeElement as HTMLElement;
    const returns = [...html.querySelectorAll('[routerlink="/courses"]')];
    expect(returns.length).toBeGreaterThan(0);
    expect(returns.some(a => a.textContent?.includes('Mis cursos'))).toBe(true);
    expect(html.textContent).not.toContain('Ciudad 3D');
  });

  it('has one level 1 heading and the HUD panels below it at level 2 (a11y, T-26.2)', async () => {
    const mockWorld3d = {
      init: vi.fn().mockResolvedValue(undefined),
      setView: vi.fn(),
      applyTheme: vi.fn(),
      setEffectsEnabled: vi.fn(),
      refreshVisibility: vi.fn(),
      destroy: vi.fn(),
      dispose: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [HexWorldPageComponent],
      providers: [
        provideRouter([]),
        { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ id: 'student-1', role: 'student' }),
            roles: computed(() => 'student'),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: { get: (): string | null => null },
              paramMap: {
                get: (key: string): string | null =>
                  key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'u1-fundamentals' : null,
              },
            },
          },
        },
      ],
    })
      .overrideComponent(HexWorldPageComponent, {
        set: {
          providers: [{ provide: World3dService, useValue: mockWorld3d }],
        },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(HexWorldPageComponent);
    fixture.detectChanges();
    fixture.componentInstance.contentsOpen.set(true);
    fixture.detectChanges();

    const html = fixture.nativeElement as HTMLElement;
    const pageHeadings = html.querySelectorAll('[role="heading"][aria-level="1"]');
    const panelHeadings = [...html.querySelectorAll('.hud-title [role="heading"]')];
    expect(pageHeadings).toHaveLength(1);
    expect(pageHeadings[0].textContent?.trim()).not.toBe('');
    expect(panelHeadings.length).toBeGreaterThan(0);
    expect(panelHeadings.every(h => h.getAttribute('aria-level') === '2')).toBe(true);
  });

  it('toggles the visual effects when clicking the FX button', async () => {
    const mockWorld3d = {
      init: vi.fn().mockResolvedValue(undefined),
      applyTheme: vi.fn(),
      setEffectsEnabled: vi.fn(),
      refreshVisibility: vi.fn(),
      destroy: vi.fn(),
      dispose: vi.fn(),
      toggleView: vi.fn().mockReturnValue('first'),
      setView: vi.fn().mockImplementation((v: unknown) => v),
    };

    await TestBed.configureTestingModule({
      imports: [HexWorldPageComponent],
      providers: [
        provideRouter([]),
        { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ id: 'student-1', role: 'student' }),
            roles: computed(() => 'student'),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: { get: (): string | null => null },
              paramMap: {
                get: (key: string): string | null =>
                  key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'u1-fundamentals' : null,
              },
            },
          },
        },
      ],
    })
      .overrideComponent(HexWorldPageComponent, {
        set: {
          providers: [{ provide: World3dService, useValue: mockWorld3d }],
        },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(HexWorldPageComponent);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    expect(comp.theme.effects()).toBe(true);

    // The effects switch lives in the HUD's Settings menu.
    const html = fixture.nativeElement as HTMLElement;
    const openSettings = (): void => {
      [...html.querySelectorAll('button')].find(b => b.textContent?.includes('Ajustes'))?.click();
      fixture.detectChanges();
    };
    const fxItem = (): HTMLElement | undefined =>
      [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(i =>
        i.textContent?.includes('FX:'),
      );
    openSettings();
    expect(fxItem()?.textContent).toContain('FX: ON');

    fxItem()?.click();
    fixture.detectChanges();

    expect(comp.theme.effects()).toBe(false);
    openSettings();
    expect(fxItem()?.textContent).toContain('FX: OFF');
    expect(mockWorld3d.setEffectsEnabled).toHaveBeenCalledWith(false);

    // Reactivate
    fxItem()?.click();
    fixture.detectChanges();

    expect(comp.theme.effects()).toBe(true);
    openSettings();
    expect(fxItem()?.textContent).toContain('FX: ON');
    expect(mockWorld3d.setEffectsEnabled).toHaveBeenCalledWith(true);
  });

  describe('content chest detail (HU-05)', () => {
    async function openSection(
      sectionId: string,
      adapter: Type<RoadmapDataPort> = InMemoryRoadmapAdapter,
      role = 'student',
    ): Promise<ComponentFixture<HexWorldPageComponent>> {
      await TestBed.configureTestingModule({
        imports: [HexWorldPageComponent],
        providers: [
          provideRouter([]),
          { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
          { provide: RoadmapDataPort, useClass: adapter },
          {
            provide: AuthService,
            useValue: {
              currentUser: signal({ id: 'student-1', role }),
              roles: computed(() => role),
            },
          },
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                queryParamMap: { get: (): string | null => null },
                paramMap: {
                  get: (key: string): string | null =>
                    key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? sectionId : null,
                },
              },
            },
          },
        ],
      })
        .overrideComponent(HexWorldPageComponent, {
          set: {
            providers: [
              {
                provide: World3dService,
                useValue: {
                  init: vi.fn().mockResolvedValue(undefined),
                  setView: vi.fn(),
                  applyTheme: vi.fn(),
                  setEffectsEnabled: vi.fn(),
                  refreshVisibility: vi.fn(),
                  startReading: vi.fn(),
                  finishReading: vi.fn(),
                  startCelebration: vi.fn(),
                  destroy: vi.fn(),
                  dispose: vi.fn(),
                },
              },
            ],
          },
        })
        .compileComponents();
      const fixture = TestBed.createComponent(HexWorldPageComponent);
      fixture.detectChanges();
      await settle();
      return fixture;
    }

    /** The chest of a node, as the 3D engine reports it when the avatar walks up to it. */
    function chestOf(nodeId: string, sectionId: string): AttachmentMarker {
      return {
        q: 0,
        r: 0,
        model: 'chest',
        ox: 0,
        oz: 0,
        rotY: 0,
        sectionId,
        moduleId: `${sectionId}-a2`,
        attachmentId: nodeId,
        title: 'Introducción de la unidad',
        description: '',
        type: 'document',
      };
    }

    async function walkUpTo(
      fixture: ComponentFixture<HexWorldPageComponent>,
      chest: AttachmentMarker,
    ): Promise<HTMLElement> {
      fixture.componentInstance.near.set(chest);
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    it('shows title, type and a pending status in text for an unlocked chest', async () => {
      const fixture = await openSection('u1');

      const html = await walkUpTo(fixture, chestOf('u1-a1', 'u1'));

      expect(html.textContent).toContain('Introducción de la unidad');
      expect(html.textContent).toContain('Contenido');
      expect(html.textContent).toContain('Pendiente');
      expect(html.textContent).toContain('Leer');
    });

    it('shows a read-only preview for a teacher, without reading or solving', async () => {
      const fixture = await openSection('u1', InMemoryRoadmapAdapter, 'teacher');

      const html = await walkUpTo(fixture, chestOf('u1-a1', 'u1'));

      expect(html.textContent).toContain('Vista previa del docente');
      expect(html.textContent).not.toContain('Leer');
    });

    it('shows a teacher the detail of the chest and a button to see its content', async () => {
      const fixture = await openSection('u1', InMemoryRoadmapAdapter, 'teacher');

      const html = await walkUpTo(fixture, chestOf('u1-a1', 'u1'));

      expect(html.textContent).toContain('Ver contenido');
      expect(html.textContent).toContain('Vista previa del docente');
      // A student reads; a teacher only looks.
      expect(html.textContent).not.toContain('Leer');
    });

    it('lets a teacher open the content and close it without registering a reading', async () => {
      const fixture = await openSection('u1', InMemoryRoadmapAdapter, 'teacher');
      const markContentRead = vi.spyOn(TestBed.inject(RoadmapStore), 'markContentRead');
      const chest = chestOf('u1-a1', 'u1');
      await walkUpTo(fixture, chest);

      fixture.componentInstance.startReading(chest);
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
      const html = fixture.nativeElement as HTMLElement;
      const button = html.querySelector<HTMLElement>('.hud-panel-reading .hud-btn');
      expect(button?.textContent).toContain('Cerrar');
      expect(html.textContent).not.toContain('Finalizar');

      fixture.componentInstance.finishReading();
      fixture.detectChanges();

      expect(markContentRead).not.toHaveBeenCalled();
      expect(fixture.componentInstance.visitedIds()).not.toContain('u1-a1');
      expect(html.querySelector('.hud-panel-reading')).toBeNull();
    });

    it('falls back to the roadmap data for a teacher when the backend refuses the detail', async () => {
      class Refusing extends InMemoryRoadmapAdapter {
        override getNodeDetail(): Observable<NodeDetail> {
          return throwError(() => ({ status: 403 }));
        }
      }
      const fixture = await openSection('u1', Refusing, 'teacher');

      const html = await walkUpTo(fixture, chestOf('u1-a1', 'u1'));

      expect(html.textContent).toContain('Introducción de la unidad');
      expect(html.textContent).toContain('Vista previa del docente');
      expect(html.textContent).not.toContain('No se pudo cargar el contenido');
    });

    it('completes a unit without challenges by reading its chests: it has no tower to pass', async () => {
      class ContentOnly extends InMemoryRoadmapAdapter {
        override getRoadmap(courseId: string): Observable<Roadmap> {
          return super.getRoadmap(courseId).pipe(
            map(roadmap => ({
              ...roadmap,
              sections: roadmap.sections.map(section =>
                section.id === 'u1'
                  ? { ...section, activities: section.activities.filter(a => a.type === 'theory') }
                  : section,
              ),
            })),
          );
        }
      }
      const fixture = await openSection('u1', ContentOnly);
      const component = fixture.componentInstance;
      const layout = (component as unknown as { layout: WorldLayout }).layout;

      expect(component.towerIds()).toEqual([]);
      expect(layout.attachments.length).toBeGreaterThan(0);
      // Its stretch needs nothing to open, and the unit is not done before reading.
      expect(component.isOpenNode('__content_u1')).toBe(true);
      expect(component.allComplete()).toBe(false);

      for (const chest of layout.attachments) {
        component.startReading(chest);
        component.finishReading();
      }
      fixture.detectChanges();

      expect(component.allComplete()).toBe(true);
    });

    it('never shows a chest of a locked unit: the island is blocked instead', async () => {
      const fixture = await openSection('u2');

      fixture.componentInstance.near.set(chestOf('u2-a1', 'u2'));
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();

      const html = fixture.nativeElement as HTMLElement;
      expect(html.querySelector('generic-empty-state')).toBeTruthy();
      expect(html.textContent).toContain('Esta unidad todavía está bloqueada');
      expect(html.textContent).not.toContain('Introducción de la unidad');
      expect(html.textContent).not.toContain('Leer');
    });

    /** In-memory port whose unlocked node details carry the material the test queues. */
    function adapterServing(materials: (NodeMaterial | undefined)[]): Type<RoadmapDataPort> {
      let calls = 0;
      return class extends InMemoryRoadmapAdapter {
        override getNodeDetail(courseId: string, nodeId: string): Observable<NodeDetail> {
          const material = materials[Math.min(calls++, materials.length - 1)];
          return super
            .getNodeDetail(courseId, nodeId)
            .pipe(
              map(detail =>
                detail.status === 'unlocked'
                  ? { ...detail, material, resourceUrl: 'https://local.example/resource-url' }
                  : detail,
              ),
            );
        }
      };
    }

    const fresh = (accessUrl: string): NodeMaterial => ({
      contentId: 'c-1',
      status: 'published',
      title: 'Guía de Courses',
      type: 'FILE',
      accessUrl,
      accessUrlExpiresAt: '2099-01-01T00:00:00Z',
    });

    function externalLinks(html: HTMLElement): string[] {
      return Array.from(html.querySelectorAll('a[target="_blank"]')).map(
        link => link.getAttribute('href') ?? '',
      );
    }

    /** Walks up to the chest and presses "Leer": the material lives in the reading panel (T-33.4). */
    async function walkUpAndRead(
      fixture: ComponentFixture<HexWorldPageComponent>,
      chest: AttachmentMarker,
    ): Promise<HTMLElement> {
      const html = await walkUpTo(fixture, chest);
      fixture.componentInstance.startReading(chest);
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
      return html;
    }

    it('opens the material with the Courses URL and never the local resourceUrl (T-42.3)', async () => {
      const fixture = await openSection(
        'u1',
        adapterServing([fresh('https://files.example/courses-guide')]),
      );

      const card = await walkUpTo(fixture, chestOf('u1-a1', 'u1'));

      // The card has a single action, "Leer"; the material opens from the reading panel (T-33.4).
      expect(card.textContent).toContain('Leer');
      expect(externalLinks(card)).toEqual([]);

      const html = await walkUpAndRead(fixture, chestOf('u1-a1', 'u1'));

      expect(html.querySelector('.hud-panel-reading')).not.toBeNull();
      expect(html.textContent).toContain('Guía de Courses');
      expect(externalLinks(html)).toEqual(['https://files.example/courses-guide']);
      expect(html.innerHTML).not.toContain('local.example');
    });

    it('shows no material block for a chest without material', async () => {
      const fixture = await openSection('u1', adapterServing([undefined]));

      const html = await walkUpTo(fixture, chestOf('u1-a1', 'u1'));

      expect(html.textContent).toContain('Pendiente');
      expect(html.querySelector('app-material-access section')).toBeNull();
      expect(externalLinks(html)).toEqual([]);
    });

    it('does not break on a material the front does not know', async () => {
      const fixture = await openSection(
        'u1',
        adapterServing([{ contentId: 'c-1', status: 'not-available' }]),
      );

      const card = await walkUpTo(fixture, chestOf('u1-a1', 'u1'));
      expect(card.textContent).toContain('Leer');

      const html = await walkUpAndRead(fixture, chestOf('u1-a1', 'u1'));
      expect(html.textContent).toContain('Material no disponible por ahora');
    });

    it('fetches the detail again when the URL is expired and opens the new one', async () => {
      const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);
      const expired = {
        ...fresh('https://files.example/old'),
        accessUrlExpiresAt: '2000-01-01T00:00:00Z',
      };
      const fixture = await openSection(
        'u1',
        adapterServing([expired, fresh('https://files.example/new')]),
      );
      const html = await walkUpAndRead(fixture, chestOf('u1-a1', 'u1'));

      html.querySelector<HTMLAnchorElement>('a[target="_blank"]')?.click();
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
      await settle();

      expect(open).toHaveBeenCalledTimes(1);
      expect(open).toHaveBeenCalledWith('https://files.example/new', '_blank');
      open.mockRestore();
    });

    describe('when the student walks away while the URL is being renewed', () => {
      /**
       * Details have an expired URL until `armed`; from then on they carry a fresh one and wait
       * for `release`. Other callers (the unit content list) also ask for details, so the switch is
       * flipped by the test right before the click instead of counting calls.
       */
      function slowRenewalAdapter(
        release: Subject<void>,
        state: { armed: boolean },
      ): Type<RoadmapDataPort> {
        return class extends InMemoryRoadmapAdapter {
          override getNodeDetail(courseId: string, nodeId: string): Observable<NodeDetail> {
            const armed = state.armed;
            const material = armed
              ? fresh('https://files.example/new')
              : {
                  ...fresh('https://files.example/old'),
                  accessUrlExpiresAt: '2000-01-01T00:00:00Z',
                };
            return super.getNodeDetail(courseId, nodeId).pipe(
              delayWhen(() => (armed ? release : of(undefined))),
              map(detail => (detail.status === 'unlocked' ? { ...detail, material } : detail)),
            );
          }
        };
      }

      async function startRenewal(release: Subject<void>): Promise<{
        fixture: ComponentFixture<HexWorldPageComponent>;
        html: HTMLElement;
      }> {
        const state = { armed: false };
        const fixture = await openSection('u1', slowRenewalAdapter(release, state));
        const html = await walkUpAndRead(fixture, chestOf('u1-a1', 'u1'));
        state.armed = true;
        html.querySelector<HTMLAnchorElement>('a[target="_blank"]')?.click();
        fixture.detectChanges();
        await settle();
        return { fixture, html };
      }

      it('keeps the detail and its link on screen while the URL is renewed', async () => {
        const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);
        const release = new Subject<void>();
        const { fixture, html } = await startRenewal(release);

        expect(html.querySelector('a[target="_blank"]')).not.toBeNull();

        release.next();
        await settle();
        fixture.detectChanges();

        expect(open).toHaveBeenCalledWith('https://files.example/new', '_blank');
        open.mockRestore();
      });

      it('opens nothing if it moved away from the chest before the new URL arrived', async () => {
        const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);
        const release = new Subject<void>();
        const { fixture, html } = await startRenewal(release);

        // Leaving means closing the reading panel and walking away from the chest.
        fixture.componentInstance.finishReading();
        fixture.componentInstance.near.set(null);
        fixture.detectChanges();
        await settle();
        release.next();
        await settle();
        // Back at the chest: the old renewal must not fire by itself.
        await walkUpTo(fixture, chestOf('u1-a1', 'u1'));
        release.next();
        await settle();
        fixture.detectChanges();

        expect(open).not.toHaveBeenCalled();
        expect(html.textContent).not.toContain('No pudimos abrir el material');
        open.mockRestore();
      });
    });

    it('says it could not open the material when the new URL is still expired', async () => {
      const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);
      const expired = {
        ...fresh('https://files.example/old'),
        accessUrlExpiresAt: '2000-01-01T00:00:00Z',
      };
      const fixture = await openSection('u1', adapterServing([expired]));
      const html = await walkUpAndRead(fixture, chestOf('u1-a1', 'u1'));

      html.querySelector<HTMLAnchorElement>('a[target="_blank"]')?.click();
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();

      expect(open).not.toHaveBeenCalled();
      expect(html.textContent).toContain('No pudimos abrir el material, intentá de nuevo');
      open.mockRestore();
    });

    it('the chest counter shows the chests read on this island over its total', async () => {
      // A chest read on another island of the same course must not count here.
      localStorage.setItem(
        `educa.visited.${COURSE_SEED_ID}`,
        JSON.stringify({ v: ['u2-a1'], p: [] }),
      );
      const fixture = await openSection('u1');
      const page = fixture.componentInstance;

      page.startReading(chestOf('u1-a1', 'u1'));
      page.finishReading();
      fixture.detectChanges();

      const pill = (fixture.nativeElement as HTMLElement).querySelector('.hex-pill-green');
      expect(pill?.textContent?.trim()).toBe('⭐ 1/1');
    });
  });

  describe('unit content list panel (HU-05, T-05.4)', () => {
    const seedUnitSize = roadmapSeed().sections[0].activities.length;

    const goToNode = vi.fn().mockReturnValue('walking');

    async function openSection(
      sectionId: string,
    ): Promise<ComponentFixture<HexWorldPageComponent>> {
      goToNode.mockClear();
      await TestBed.configureTestingModule({
        imports: [HexWorldPageComponent],
        providers: [
          provideRouter([]),
          { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
          { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
          {
            provide: AuthService,
            useValue: {
              currentUser: signal({ id: 'student-1', role: 'student' }),
              roles: computed(() => 'student'),
            },
          },
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                queryParamMap: { get: (): string | null => null },
                paramMap: {
                  get: (key: string): string | null =>
                    key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? sectionId : null,
                },
              },
            },
          },
        ],
      })
        .overrideComponent(HexWorldPageComponent, {
          set: {
            providers: [
              {
                provide: World3dService,
                useValue: {
                  init: vi.fn().mockResolvedValue(undefined),
                  applyTheme: vi.fn(),
                  setEffectsEnabled: vi.fn(),
                  refreshVisibility: vi.fn(),
                  goToNode,
                  destroy: vi.fn(),
                  dispose: vi.fn(),
                },
              },
            ],
          },
        })
        .compileComponents();
      const fixture = TestBed.createComponent(HexWorldPageComponent);
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
      return fixture;
    }

    function panelOf(fixture: ComponentFixture<HexWorldPageComponent>): HTMLElement | null {
      return (fixture.nativeElement as HTMLElement).querySelector(
        'aside[aria-label="Nodos de la unidad"]',
      );
    }

    it('lists the unit content with its status and a link to each chest (CA1, CA3)', async () => {
      const fixture = await openSection('u1');

      const panel = panelOf(fixture);

      expect(panel?.textContent).toContain('Introducción de la unidad');
      expect(panel?.textContent).toContain('Pendiente');
      expect(panel?.textContent).toContain('Leíste 0 de 1');
      expect(panel?.querySelector('a')?.getAttribute('href')).toBe(
        `/roadmap/play/${COURSE_SEED_ID}/u1?node=u1-a1`,
      );
    });

    it('blocks a locked unit and never lists its content panel (CA2)', async () => {
      const fixture = await openSection('u2');

      const html = fixture.nativeElement as HTMLElement;
      expect(html.querySelector('generic-empty-state')).toBeTruthy();
      expect(html.textContent).toContain('Esta unidad todavía está bloqueada');
      expect(panelOf(fixture)).toBeNull();
      expect(html.textContent).not.toContain('Introducción de la unidad');
    });

    it('lists every node of the unit, not only the content ones (HU-14)', async () => {
      const fixture = await openSection('u1');

      const items = panelOf(fixture)?.querySelectorAll('li') ?? [];

      expect(items.length).toBe(seedUnitSize);
    });

    it('says why each locked node of the unit is locked (HU-14)', async () => {
      const fixture = await openSection('u1');

      const panel = panelOf(fixture);
      const locked = [...(panel?.querySelectorAll('li') ?? [])].filter(item =>
        item.textContent?.includes('Bloqueado'),
      );

      expect(locked.length).toBeGreaterThan(0);
      for (const item of locked) {
        expect(item.textContent).toContain('Bloqueado');
        expect(item.textContent).toContain('Motivo: ');
      }
    });

    it('blocks a unit whose own rules are not met, reaching it by URL too', async () => {
      // The backend never reports `unit_prerequisite_pending`: the lock is derived on the front.
      const rule = roadmapSeed();
      rule.sections[1].prerequisiteSectionIds = [rule.sections[0].id];
      localStorage.setItem('roadmap-mock-v3', JSON.stringify(rule));

      const fixture = await openSection('u2');
      const page = html(fixture);

      expect(page.querySelector('generic-empty-state')).toBeTruthy();
      expect(page.textContent).toContain('Esta unidad todavía está bloqueada');
      expect(page.textContent).toContain('Fundamentos');
      expect(panelOf(fixture)).toBeNull();
    });

    it('takes the character to the node in the link (a content goes to its chest)', async () => {
      const fixture = await openSection('u1');

      fixture.componentRef.setInput('node', 'u1-a1');
      fixture.detectChanges();
      await settle();

      expect(goToNode).toHaveBeenCalledWith('u1-a1');
    });

    it('takes the character to a challenge too, not only to chests', async () => {
      const fixture = await openSection('u1');

      // u1-a3 is the unit's guided practice (a practical challenge tower)
      fixture.componentRef.setInput('node', 'u1-a3');
      fixture.detectChanges();
      await settle();

      expect(goToNode).toHaveBeenCalledWith('u1-a3');
    });

    it('says the node is under the fog when the character cannot walk there yet', async () => {
      const fixture = await openSection('u1');
      const info = vi.spyOn(TestBed.inject(ToastService), 'info');
      goToNode.mockReturnValueOnce('fogged');

      fixture.componentRef.setInput('node', 'u1-a4');
      fixture.detectChanges();
      await settle();

      expect(info).toHaveBeenCalledWith(expect.stringContaining('bajo la niebla'));
    });

    it('says the node has no place in the map instead of doing nothing', async () => {
      const fixture = await openSection('u1');
      const info = vi.spyOn(TestBed.inject(ToastService), 'info');
      goToNode.mockReturnValueOnce('nowhere');

      fixture.componentRef.setInput('node', 'u1-a1');
      fixture.detectChanges();
      await settle();

      expect(info).toHaveBeenCalledWith(
        '📍 «Introducción de la unidad» no tiene un lugar en este mapa.',
      );
    });

    it('walks again when the same node is tapped once more (its link leaves the URL as it is)', async () => {
      const fixture = await openSection('u1');
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      fixture.componentRef.setInput('node', 'u1-a1');
      fixture.detectChanges();
      await settle();
      expect(goToNode).toHaveBeenCalledTimes(1);

      // e.g. the student cut the walk short with the keyboard and taps the node again
      panelOf(fixture)?.querySelector<HTMLAnchorElement>('a[href$="node=u1-a1"]')?.click();
      fixture.detectChanges();
      await settle();

      expect(goToNode).toHaveBeenCalledTimes(2);
      expect(goToNode).toHaveBeenLastCalledWith('u1-a1');
    });

    it('leaves a tap on a different node to the URL change, so it does not walk twice', async () => {
      const fixture = await openSection('u1');
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      fixture.componentRef.setInput('node', 'u1-a3');
      fixture.detectChanges();
      await settle();
      goToNode.mockClear();

      panelOf(fixture)?.querySelector<HTMLAnchorElement>('a[href$="node=u1-a1"]')?.click();
      fixture.detectChanges();
      await settle();

      expect(goToNode).not.toHaveBeenCalled();
    });

    it('says nothing while the world or the character are still loading', async () => {
      const fixture = await openSection('u1');
      const info = vi.spyOn(TestBed.inject(ToastService), 'info');
      goToNode.mockReturnValueOnce('notReady');

      fixture.componentRef.setInput('node', 'u1-a1');
      fixture.detectChanges();
      await settle();

      expect(goToNode).toHaveBeenCalledWith('u1-a1');
      expect(info).not.toHaveBeenCalled();
    });

    it('hides and shows the panel from the HUD button', async () => {
      const fixture = await openSection('u1');

      fixture.componentInstance.contentsOpen.set(false);
      fixture.detectChanges();

      expect(panelOf(fixture)).toBeNull();
    });
  });

  describe('market access (T-40.4)', () => {
    async function openSection(
      sectionId: string,
    ): Promise<ComponentFixture<HexWorldPageComponent>> {
      await TestBed.configureTestingModule({
        imports: [HexWorldPageComponent],
        providers: [
          provideRouter([]),
          { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
          { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
          {
            provide: AuthService,
            useValue: {
              currentUser: signal({ id: 'student-1', role: 'student' }),
              roles: computed(() => 'student'),
            },
          },
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                queryParamMap: { get: (): string | null => null },
                paramMap: {
                  get: (key: string): string | null =>
                    key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? sectionId : null,
                },
              },
            },
          },
        ],
      })
        .overrideComponent(HexWorldPageComponent, {
          set: {
            providers: [
              {
                provide: World3dService,
                useValue: {
                  init: vi.fn().mockResolvedValue(undefined),
                  setView: vi.fn(),
                  applyTheme: vi.fn(),
                  setEffectsEnabled: vi.fn(),
                  refreshVisibility: vi.fn(),
                  startReading: vi.fn(),
                  finishReading: vi.fn(),
                  destroy: vi.fn(),
                  dispose: vi.fn(),
                },
              },
            ],
          },
        })
        .overrideComponent(ShopInteriorComponent, {
          set: {
            providers: [
              {
                provide: DungeonShop3dService,
                useValue: {
                  init: vi.fn().mockResolvedValue(undefined),
                  resize: vi.fn(),
                  destroy: vi.fn(),
                  triggerVendorReaction: vi.fn(),
                },
              },
            ],
          },
        })
        .compileComponents();
      const fixture = TestBed.createComponent(HexWorldPageComponent);
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
      return fixture;
    }

    /** The market of the world, as the 3D engine reports it when the avatar walks up to it. */
    function marketMarker(): ModulePlaced {
      return {
        q: 0,
        r: 0,
        model: 'market',
        ox: 0,
        oz: 0,
        rotY: 0,
        sectionId: 'u1',
        moduleId: 'u1-market',
        title: 'Mercado',
      };
    }

    async function walkUpToMarket(
      fixture: ComponentFixture<HexWorldPageComponent>,
    ): Promise<HTMLElement> {
      fixture.componentInstance.nearMarket.set(marketMarker());
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    it('opens the 3D shop interior when the student walks up to the market (T-40.7)', async () => {
      const fixture = await openSection('u1');
      const router = TestBed.inject(Router);
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      const html = await walkUpToMarket(fixture);

      const cta = html.querySelector<HTMLElement>('.market-access-cta');
      expect(cta).toBeTruthy();
      expect(html.querySelector('app-market-access')).toBeTruthy();

      cta!.click();
      await settle();
      fixture.detectChanges();

      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-shop-interior'),
      ).toBeTruthy();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('leaves no simulated purchase anywhere in the world (criterion of T-40.4)', async () => {
      const fixture = await openSection('u1');
      const page = fixture.componentInstance as unknown as Record<string, unknown>;

      const html = await walkUpToMarket(fixture);
      const text = html.textContent ?? '';

      expect(text).not.toContain('Comprar');
      expect(text).not.toContain('🪙');
      expect(html.querySelector('app-dungeon-shop-modal')).toBeNull();
      // The local coin balance, the locally owned list and the local catalog are gone.
      expect(page['coins']).toBeUndefined();
      expect(page['owned']).toBeUndefined();
      expect(page['shop']).toBeUndefined();
      expect(page['inShop']).toBeDefined();
      expect((page['inShop'] as () => boolean)()).toBe(false);
      expect(page['buy']).toBeUndefined();
    });

    it('opens the 3D shop interior with the E key while standing next to the market (T-40.7)', async () => {
      const fixture = await openSection('u1');
      const router = TestBed.inject(Router);
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      await walkUpToMarket(fixture);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'e' }));
      await settle();
      fixture.detectChanges();

      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-shop-interior'),
      ).toBeTruthy();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('ignores V and X while the shop owns the screen (T-40.7)', async () => {
      const fixture = await openSection('u1');
      const page = fixture.componentInstance;
      await walkUpToMarket(fixture);

      const cta = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
        '.market-access-cta',
      );
      cta!.click();
      await settle();
      fixture.detectChanges();
      expect(page.inShop()).toBe(true);

      const before = page.view();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'v' }));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'x' }));
      fixture.detectChanges();

      expect(page.view()).toBe(before);
      expect(page.inShop()).toBe(true);
    });

    it('does not open talk with E while the shop owns the screen (T-40.7)', async () => {
      const fixture = await openSection('u1');
      const page = fixture.componentInstance;
      await walkUpToMarket(fixture);
      page.nearNpc.set({
        moduleId: 'u1-a2',
        character: { name: 'Keeper', emoji: '🧙' },
      } as unknown as NpcSpot);

      const cta = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
        '.market-access-cta',
      );
      cta!.click();
      await settle();
      fixture.detectChanges();
      expect(page.inShop()).toBe(true);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'e' }));
      fixture.detectChanges();

      expect((fixture.nativeElement as HTMLElement).querySelector('app-npc-dialogue')).toBeNull();
      expect(page.inShop()).toBe(true);
    });

    it('does not fire goToMarket with the E key while the shop interior is open (T-40.7)', async () => {
      const fixture = await openSection('u1');
      const router = TestBed.inject(Router);
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      await walkUpToMarket(fixture);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'e' }));
      await settle();
      fixture.detectChanges();

      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-shop-interior'),
      ).toBeTruthy();

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'e' }));
      await settle();

      expect(navigate).not.toHaveBeenCalled();
    });

    it('closes the 3D shop interior with the Escape key (T-40.7)', async () => {
      const fixture = await openSection('u1');
      const router = TestBed.inject(Router);
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      await walkUpToMarket(fixture);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'e' }));
      await settle();
      fixture.detectChanges();

      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-shop-interior'),
      ).toBeTruthy();

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await settle();
      fixture.detectChanges();

      expect((fixture.nativeElement as HTMLElement).querySelector('app-shop-interior')).toBeNull();
      expect(fixture.componentInstance.inShop()).toBe(false);
      expect(navigate).not.toHaveBeenCalled();
    });

    it('does nothing with the Escape key when the shop interior is not open (T-40.7)', async () => {
      const fixture = await openSection('u1');
      const router = TestBed.inject(Router);
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      await settle();

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await settle();

      expect((fixture.nativeElement as HTMLElement).querySelector('app-shop-interior')).toBeNull();
      expect(fixture.componentInstance.inShop()).toBe(false);
      expect(navigate).not.toHaveBeenCalled();
    });

    it('opens the shop interior with Enter when nothing else has the focus (T-40.7)', async () => {
      const fixture = await openSection('u1');
      const router = TestBed.inject(Router);
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      await walkUpToMarket(fixture);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      await settle();
      fixture.detectChanges();

      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-shop-interior'),
      ).toBeTruthy();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('leaves Enter to a focused link instead of hijacking it for the Market (HU-14, T-14.3)', async () => {
      const fixture = await openSection('u1');
      const router = TestBed.inject(Router);
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      await walkUpToMarket(fixture);

      const link = document.createElement('a');
      document.body.appendChild(link);
      const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
      link.dispatchEvent(enter);
      link.remove();

      expect(navigate).not.toHaveBeenCalled();
      expect(enter.defaultPrevented).toBe(false);
    });

    it('does not hijack the E key when the student is away from the market', async () => {
      const fixture = await openSection('u1');
      const router = TestBed.inject(Router);
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      await settle();

      expect((fixture.nativeElement as HTMLElement).querySelector('app-market-access')).toBeNull();

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'e' }));

      expect(navigate).not.toHaveBeenCalled();
    });
  });

  describe('mandatory-reading pill (HU-19, T-19.2)', () => {
    async function openSectionWithReadingProgress(
      progress: { mandatoryTotal: number; readCount: number; complete: boolean } | undefined,
      studentId: string | null = 'student-1',
      toastSpy?: ReturnType<typeof vi.fn>,
    ): Promise<{
      fixture: ComponentFixture<HexWorldPageComponent>;
      adapter: InMemoryRoadmapAdapter;
    }> {
      const adapter = new InMemoryRoadmapAdapter();
      vi.spyOn(adapter, 'getSectionReadingProgress').mockReturnValue(
        progress
          ? of({ sectionId: 'u1', ...progress })
          : throwError(() => new Error('student.not-enrolled')),
      );

      await TestBed.configureTestingModule({
        imports: [HexWorldPageComponent],
        providers: [
          provideRouter([]),
          { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
          { provide: RoadmapDataPort, useValue: adapter },
          ...(toastSpy
            ? [{ provide: ToastService, useValue: { info: vi.fn(), error: toastSpy } }]
            : []),
          {
            provide: AuthService,
            useValue: {
              currentUser: signal(studentId ? { id: studentId, role: 'student' } : null),
              roles: computed(() => (studentId ? 'student' : undefined)),
            },
          },
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                queryParamMap: { get: (): string | null => null },
                paramMap: {
                  get: (key: string): string | null =>
                    key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'u1' : null,
                },
              },
            },
          },
        ],
      })
        .overrideComponent(HexWorldPageComponent, {
          set: {
            providers: [
              {
                provide: World3dService,
                useValue: {
                  init: vi.fn().mockResolvedValue(undefined),
                  setView: vi.fn(),
                  applyTheme: vi.fn(),
                  setEffectsEnabled: vi.fn(),
                  refreshVisibility: vi.fn(),
                  startReading: vi.fn(),
                  finishReading: vi.fn(),
                  destroy: vi.fn(),
                  dispose: vi.fn(),
                },
              },
            ],
          },
        })
        .compileComponents();
      const fixture = TestBed.createComponent(HexWorldPageComponent);
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
      return { fixture, adapter };
    }

    function pillOf(fixture: ComponentFixture<HexWorldPageComponent>): HTMLElement | null {
      return (fixture.nativeElement as HTMLElement).querySelector('.hex-pill-violet');
    }

    it('shows «X de Y» when the unit has mandatory readings (CA1)', async () => {
      const { fixture } = await openSectionWithReadingProgress({
        mandatoryTotal: 5,
        readCount: 3,
        complete: false,
      });

      expect(pillOf(fixture)?.textContent?.trim()).toBe('📖 3 de 5');
    });

    it('shows «sin lecturas obligatorias» when the unit has none (CA3)', async () => {
      const { fixture } = await openSectionWithReadingProgress({
        mandatoryTotal: 0,
        readCount: 0,
        complete: true,
      });

      expect(pillOf(fixture)?.textContent?.trim()).toBe('📖 sin lecturas obligatorias');
    });

    it('hides the pill when the request fails (e.g. student.not-enrolled)', async () => {
      const { fixture } = await openSectionWithReadingProgress(undefined);

      expect(pillOf(fixture)).toBeNull();
    });

    it('calls getSectionReadingProgress with the logged-in student id for student-alpha (T-14.1)', async () => {
      const { adapter } = await openSectionWithReadingProgress(
        { mandatoryTotal: 2, readCount: 1, complete: false },
        'student-alpha',
      );
      expect(adapter.getSectionReadingProgress).toHaveBeenCalledWith(
        'student-alpha',
        COURSE_SEED_ID,
        'u1',
      );
    });

    it('calls getSectionReadingProgress with the logged-in student id for student-beta (T-14.1)', async () => {
      const { adapter } = await openSectionWithReadingProgress(
        { mandatoryTotal: 2, readCount: 1, complete: false },
        'student-beta',
      );
      expect(adapter.getSectionReadingProgress).toHaveBeenCalledWith(
        'student-beta',
        COURSE_SEED_ID,
        'u1',
      );
    });

    it('does not call getSectionReadingProgress and announces error when there is no session (T-14.1)', async () => {
      const toastErrorSpy = vi.fn();
      const { adapter, fixture } = await openSectionWithReadingProgress(
        { mandatoryTotal: 2, readCount: 1, complete: false },
        null,
        toastErrorSpy,
      );

      expect(adapter.getSectionReadingProgress).not.toHaveBeenCalled();
      expect(pillOf(fixture)).toBeNull();
      expect(toastErrorSpy).toHaveBeenCalledWith(expect.stringContaining('Iniciá sesión'));
    });
  });

  describe('mandatory-reading pill updates without reloading (HU-19, T-19.3)', () => {
    /** The chest of a node, as the 3D engine reports it when the avatar walks up to it. */
    function chestOf(nodeId: string, sectionId: string): AttachmentMarker {
      return {
        q: 0,
        r: 0,
        model: 'chest',
        ox: 0,
        oz: 0,
        rotY: 0,
        sectionId,
        moduleId: `${sectionId}-a2`,
        attachmentId: nodeId,
        title: 'Introducción de la unidad',
        description: '',
        type: 'document',
      };
    }

    async function openSection(
      sectionId: string,
    ): Promise<ComponentFixture<HexWorldPageComponent>> {
      await TestBed.configureTestingModule({
        imports: [HexWorldPageComponent],
        providers: [
          provideRouter([]),
          { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
          { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
          {
            provide: AuthService,
            useValue: {
              currentUser: signal({ id: 'student-1', role: 'student' }),
              roles: computed(() => 'student'),
            },
          },
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                queryParamMap: { get: (): string | null => null },
                paramMap: {
                  get: (key: string): string | null =>
                    key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? sectionId : null,
                },
              },
            },
          },
        ],
      })
        .overrideComponent(HexWorldPageComponent, {
          set: {
            providers: [
              {
                provide: World3dService,
                useValue: {
                  init: vi.fn().mockResolvedValue(undefined),
                  setView: vi.fn(),
                  applyTheme: vi.fn(),
                  setEffectsEnabled: vi.fn(),
                  refreshVisibility: vi.fn(),
                  startReading: vi.fn(),
                  finishReading: vi.fn(),
                  destroy: vi.fn(),
                  dispose: vi.fn(),
                },
              },
            ],
          },
        })
        .compileComponents();
      const fixture = TestBed.createComponent(HexWorldPageComponent);
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
      return fixture;
    }

    function pillOf(fixture: ComponentFixture<HexWorldPageComponent>): HTMLElement | null {
      return (fixture.nativeElement as HTMLElement).querySelector('.hex-pill-violet');
    }

    it('goes from «0 de 1» to «1 de 1» right after marking the content read, with no reload', async () => {
      // 'u1-a1' is the only mandatory CONTENT node of section u1 in the seed (roadmapSeed()).
      const fixture = await openSection('u1');
      const page = fixture.componentInstance;

      expect(pillOf(fixture)?.textContent?.trim()).toBe('📖 0 de 1');

      page.startReading(chestOf('u1-a1', 'u1'));
      page.finishReading();
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();

      expect(pillOf(fixture)?.textContent?.trim()).toBe('📖 1 de 1');
    });
  });

  describe('inventory panel (T-40.3)', () => {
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

    async function openWorld(
      role: string,
      port: SpyInventoryPort,
      sectionId = 'u1',
    ): Promise<ComponentFixture<HexWorldPageComponent>> {
      await TestBed.configureTestingModule({
        imports: [HexWorldPageComponent],
        providers: [
          provideRouter([]),
          { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
          { provide: InventoryDataPort, useValue: port },
          {
            provide: AuthService,
            useValue: {
              currentUser: signal({ id: 'student-1', role }),
              roles: computed(() => role),
            },
          },
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                queryParamMap: { get: (): string | null => null },
                paramMap: {
                  get: (key: string): string | null =>
                    key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? sectionId : null,
                },
              },
            },
          },
        ],
      })
        .overrideComponent(HexWorldPageComponent, {
          set: {
            providers: [{ provide: World3dService, useValue: worldStub() }],
          },
        })
        .compileComponents();
      const fixture = TestBed.createComponent(HexWorldPageComponent);
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
      return fixture;
    }

    /**
     * Host of the inventory toggle. `aria-expanded` is bound on the host, and the one on the
     * "Ver en lista" toggle cannot be told apart by attribute alone, so the inventory toggle is
     * located through the panel it controls.
     */
    function toggleHost(fixture: ComponentFixture<HexWorldPageComponent>): HTMLElement {
      const host = html(fixture).querySelector<HTMLElement>(
        'generic-button[aria-controls="inventory-panel"]',
      );
      expect(host).toBeTruthy();
      return host!;
    }

    /** The native button inside the toggle, which is what actually holds the focus. */
    function toggleOf(fixture: ComponentFixture<HexWorldPageComponent>): HTMLButtonElement {
      const button = toggleHost(fixture).querySelector('button');
      expect(button).toBeTruthy();
      return button!;
    }

    async function openPanel(
      fixture: ComponentFixture<HexWorldPageComponent>,
    ): Promise<ComponentFixture<HexWorldPageComponent>> {
      toggleOf(fixture).click();
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
      return fixture;
    }

    function text(fixture: ComponentFixture<HexWorldPageComponent>): string {
      return html(fixture).textContent ?? '';
    }

    function retryOf(fixture: ComponentFixture<HexWorldPageComponent>): HTMLButtonElement | null {
      return (
        Array.from(html(fixture).querySelectorAll('button')).find(b =>
          b.textContent?.includes('Reintentar'),
        ) ?? null
      );
    }

    it('reads the inventory once on entry for a student session', async () => {
      const port = new SpyInventoryPort();
      await openWorld('student', port);

      expect(port.calls).toEqual([COURSE_SEED_ID]);
    });

    it('renders the HUD with the student’s lives and items', async () => {
      const port = new SpyInventoryPort();
      const fixture = await openWorld('student', port);
      await openPanel(fixture);

      expect(html(fixture).querySelector('app-inventory-hud')).toBeTruthy();
      expect(text(fixture)).toContain('MI INVENTARIO');
      expect(text(fixture)).toContain('3 de 3 vidas');
    });

    it('shows the empty state when the student owns nothing', async () => {
      const port = new SpyInventoryPort();
      port.response = of(seedView({ items: [] }));
      const fixture = await openWorld('student', port);
      await openPanel(fixture);

      expect(html(fixture).querySelector('generic-empty-state')).toBeTruthy();
      expect(text(fixture)).toContain('Todavía no tenés ítems');
    });

    it('marks the bar as out of date and shows the notice when the reading is stale', async () => {
      const port = new SpyInventoryPort();
      port.response = of(seedView({ stale: true, notice: 'Accounting no respondió' }));
      const fixture = await openWorld('student', port);
      await openPanel(fixture);

      // The mark is text in the toggle, not only a colour.
      expect(toggleOf(fixture).textContent).toContain('desactualizado');
      expect(text(fixture)).toContain('Datos desactualizados');
      expect(text(fixture)).toContain('Accounting no respondió');
    });

    it('offers no retry on 403, because retrying cannot enrol the student', async () => {
      const port = new SpyInventoryPort();
      port.response = throwError(() => new InventoryApiError('no inscripto', 403, 'not-enrolled'));
      const fixture = await openWorld('student', port);
      await openPanel(fixture);

      expect(text(fixture)).toContain('No estás inscripto en este curso');
      expect(retryOf(fixture)).toBeNull();
    });

    it('offers a retry on 503 and re-reads when it is pressed', async () => {
      const port = new SpyInventoryPort();
      port.response = throwError(() => new InventoryApiError('sin inventario', 503, 'unavailable'));
      const fixture = await openWorld('student', port);
      await openPanel(fixture);

      expect(text(fixture)).toContain('Inventario no disponible');
      const retry = retryOf(fixture);
      expect(retry).toBeTruthy();

      port.response = of(seedView());
      retry!.click();
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();

      expect(port.calls.length).toBe(2);
      expect(html(fixture).querySelector('app-inventory-hud')).toBeTruthy();
    });

    it('never calls the port and never renders the button for a teacher session', async () => {
      const port = new SpyInventoryPort();
      const fixture = await openWorld('teacher', port);

      expect(port.calls).toEqual([]);
      expect(
        html(fixture).querySelector('generic-button[aria-controls="inventory-panel"]'),
      ).toBeNull();
      expect(html(fixture).querySelector('app-inventory-hud')).toBeNull();
    });

    it('never calls the port for an admin session either', async () => {
      const port = new SpyInventoryPort();
      const fixture = await openWorld('admin', port);

      expect(port.calls).toEqual([]);
      expect(
        html(fixture).querySelector('generic-button[aria-controls="inventory-panel"]'),
      ).toBeNull();
    });

    it('keeps the world alive when the inventory fails', async () => {
      const port = new SpyInventoryPort();
      port.response = throwError(() => new Error('boom'));
      const fixture = await openWorld('student', port);
      await openPanel(fixture);

      // The world resolved its section and still renders its canvas and its bar.
      expect(fixture.componentInstance.missing()).toBe(false);
      expect(html(fixture).querySelector('canvas.hex-canvas')).toBeTruthy();
      expect(html(fixture).querySelector('.hex-hud')).toBeTruthy();
      expect(fixture.componentInstance.title()).toContain('Fundamentos');
      // And the failure stays inside the panel instead of taking the page over.
      expect(html(fixture).querySelector('.hex-overlay-error')).toBeNull();
      expect(text(fixture)).toContain('No se pudo cargar el inventario');
    });

    it('starts closed and toggles the panel, keeping aria-expanded in step', async () => {
      const port = new SpyInventoryPort();
      const fixture = await openWorld('student', port);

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
      const fixture = await openWorld('student', port);
      await openPanel(fixture);

      // Focus is inside the panel, on the retry button.
      const retry = retryOf(fixture);
      expect(retry).toBeTruthy();
      retry!.focus();
      expect(document.activeElement).toBe(retry);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();

      expect(html(fixture).querySelector('app-inventory-hud')).toBeNull();
      // Focus goes back to the toggle, never into the canvas.
      expect(document.activeElement).toBe(toggleOf(fixture));
      expect(document.activeElement).not.toBe(html(fixture).querySelector('canvas'));
    });

    it('leaves the focus untouched on Escape when the panel does not own it', async () => {
      const port = new SpyInventoryPort();
      const fixture = await openWorld('student', port);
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

  describe('inventory panel and Market shortcuts (T-40.3)', () => {
    /** Always fails, so the panel shows the retry button that has to keep the shortcuts sane. */
    class SpyInventoryPort extends InventoryDataPort {
      calls: string[] = [];

      getInventory(): Observable<InventoryView> {
        this.calls.push(COURSE_SEED_ID);
        return throwError(() => new InventoryApiError('sin inventario', 503, 'unavailable'));
      }
    }

    async function openAtMarket(
      port: SpyInventoryPort,
    ): Promise<ComponentFixture<HexWorldPageComponent>> {
      await TestBed.configureTestingModule({
        imports: [HexWorldPageComponent],
        providers: [
          provideRouter([]),
          { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
          { provide: InventoryDataPort, useValue: port },
          {
            provide: AuthService,
            useValue: {
              currentUser: signal({ id: 'student-1', role: 'student' }),
              roles: computed(() => 'student'),
            },
          },
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                queryParamMap: { get: (): string | null => null },
                paramMap: {
                  get: (key: string): string | null =>
                    key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'u1' : null,
                },
              },
            },
          },
        ],
      })
        .overrideComponent(HexWorldPageComponent, {
          set: {
            providers: [
              { provide: World3dService, useValue: worldStub() },
              {
                provide: DungeonShop3dService,
                useValue: {
                  init: vi.fn().mockResolvedValue(undefined),
                  resize: vi.fn(),
                  destroy: vi.fn(),
                  triggerVendorReaction: vi.fn(),
                },
              },
            ],
          },
        })
        .compileComponents();
      const fixture = TestBed.createComponent(HexWorldPageComponent);
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
      // Standing on the market tile is the precondition of the E/Enter shortcut.
      fixture.componentInstance.nearMarket.set({
        q: 0,
        r: 0,
        model: 'market',
        ox: 0,
        oz: 0,
        rotY: 0,
        sectionId: 'u1',
        moduleId: 'u1-market',
        title: 'Mercado',
      });
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
      return fixture;
    }

    /** Native button of the inventory toggle, the one that can hold the focus. */
    function toggleButton(fixture: ComponentFixture<HexWorldPageComponent>): HTMLButtonElement {
      const host = html(fixture).querySelector<HTMLElement>(
        'generic-button[aria-controls="inventory-panel"]',
      );
      expect(host).toBeTruthy();
      const button = host!.querySelector('button');
      expect(button).toBeTruthy();
      return button!;
    }

    /** Native button of the Market call to action. */
    function marketCta(fixture: ComponentFixture<HexWorldPageComponent>): HTMLButtonElement {
      const cta = html(fixture).querySelector<HTMLElement>('.market-access-cta');
      expect(cta).toBeTruthy();
      const button = cta!.querySelector('button');
      expect(button).toBeTruthy();
      return button!;
    }

    it('does not reach the Market when Enter is pressed on the inventory retry', async () => {
      const fixture = await openAtMarket(new SpyInventoryPort());
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      toggleButton(fixture).click();
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();

      const retry = Array.from(html(fixture).querySelectorAll('button')).find(b =>
        b.textContent?.includes('Reintentar'),
      );
      expect(retry).toBeTruthy();

      // Enter on a focused button is the browser's own activation, so the page must not also
      // read it as "walk into the Market".
      retry!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

      expect(navigate).not.toHaveBeenCalled();
    });

    it('keeps V and X working while a button holds the focus', async () => {
      const fixture = await openAtMarket(new SpyInventoryPort());
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const page = fixture.componentInstance as unknown as { view(): string };
      const before = page.view();

      const toggle = toggleButton(fixture);
      toggle.focus();

      toggle.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', bubbles: true }));
      toggle.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }));
      fixture.detectChanges();

      // The camera starts in the free view (the theme's default) and V copies the engine's cycle,
      // which the engine double answers with `first`.
      expect(before).toBe('free');
      expect(page.view()).toBe('first');
      expect(navigate).not.toHaveBeenCalled();
    });

    it('switches camera view using 1, 2, and 3 keys', async () => {
      const fixture = await openAtMarket(new SpyInventoryPort());
      const page = fixture.componentInstance as unknown as { view(): string };
      const toggle = toggleButton(fixture);
      toggle.focus();

      toggle.dispatchEvent(
        new KeyboardEvent('keydown', { key: '1', code: 'Digit1', bubbles: true }),
      );
      fixture.detectChanges();
      expect(page.view()).toBe('first');

      toggle.dispatchEvent(
        new KeyboardEvent('keydown', { key: '2', code: 'Digit2', bubbles: true }),
      );
      fixture.detectChanges();
      expect(page.view()).toBe('third');

      toggle.dispatchEvent(
        new KeyboardEvent('keydown', { key: '3', code: 'Digit3', bubbles: true }),
      );
      fixture.detectChanges();
      expect(page.view()).toBe('free');
    });

    it('does not change camera on modified number keys and still toggles effects with X', async () => {
      const fixture = await openAtMarket(new SpyInventoryPort());
      const page = fixture.componentInstance as unknown as { view(): string };
      const toggle = toggleButton(fixture);
      toggle.focus();

      const before = page.view();
      for (const mod of [
        { ctrlKey: true },
        { altKey: true },
        { shiftKey: true },
        { metaKey: true },
      ]) {
        toggle.dispatchEvent(
          new KeyboardEvent('keydown', { key: '1', code: 'Digit1', bubbles: true, ...mod }),
        );
      }
      fixture.detectChanges();
      expect(page.view()).toBe(before);

      // Numpad path still works.
      toggle.dispatchEvent(new KeyboardEvent('keydown', { code: 'Numpad2', bubbles: true }));
      fixture.detectChanges();
      expect(page.view()).toBe('third');

      // X still toggles effects (regression guard for the shortcut swallowing bug).
      const world3d = (
        fixture.componentInstance as unknown as {
          world3d: { setEffectsEnabled: ReturnType<typeof vi.fn> };
        }
      ).world3d;
      world3d.setEffectsEnabled.mockClear();
      toggle.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }));
      fixture.detectChanges();
      expect(world3d.setEffectsEnabled).toHaveBeenCalled();
    });

    it('includes camera option in settings dropdown', async () => {
      const fixture = await openAtMarket(new SpyInventoryPort());
      const comp = fixture.componentInstance as unknown as {
        settingsItems(): { id: string; label: string }[];
      };
      const cameraItems = comp.settingsItems().filter(item => item.id.startsWith('camera:'));
      expect(cameraItems.length).toBe(3);
      expect(cameraItems.some(item => item.id === 'camera:first')).toBe(true);
    });

    it('sets the camera view from the settings dropdown', async () => {
      const fixture = await openAtMarket(new SpyInventoryPort());
      const comp = fixture.componentInstance as unknown as {
        onSetting(item: { id: string }): void;
        view(): string;
        world3d: { setView: ReturnType<typeof vi.fn> };
      };
      comp.onSetting({ id: 'camera:first' });
      fixture.detectChanges();
      expect(comp.world3d.setView).toHaveBeenCalledWith('first');
      expect(comp.view()).toBe('first');
    });

    it('opens the shop interior with Enter on the CTA button instead of navigating (T-40.7)', async () => {
      const fixture = await openAtMarket(new SpyInventoryPort());
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      const cta = marketCta(fixture);
      // Enter fires the native click, which opens the in-world shop (no navigation).
      cta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      cta.click();
      await settle();
      fixture.detectChanges();

      expect(html(fixture).querySelector('app-shop-interior')).toBeTruthy();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('opens the shop interior with a click instead of navigating (T-40.7)', async () => {
      const fixture = await openAtMarket(new SpyInventoryPort());
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      marketCta(fixture).click();
      await settle();
      fixture.detectChanges();

      expect(html(fixture).querySelector('app-shop-interior')).toBeTruthy();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('points nextObjective to unread open annexes first (blocked) and skips fogged stretches', async () => {
      const fixture = await openAtMarket(new SpyInventoryPort());
      const comp = fixture.componentInstance;

      // In u1, the first open stretch has an unread annex (u1-a1) blocking the challenge tower (u1-a2)
      expect(comp.nextObjective()).toEqual({ nodeId: 'u1-a1', status: 'blocked' });

      // Once u1-a1 is read, the challenge tower u1-a2 becomes ready
      TestBed.inject(RoadmapStore).markContentRead('u1-a1');
      fixture.detectChanges();
      expect(comp.nextObjective()).toEqual({ nodeId: 'u1-a2', status: 'ready' });
    });
  });

  describe('streak HUD in the world (HU-73, T-73.3)', () => {
    /**
     * In-memory roadmap whose `getProgress` always fails, like the real backend when Accounting
     * is down (student.not-enrolled 403 / 503). The world still loads (roadmap and level come from
     * other calls), but `RoadmapStore.progress()` resolves to `undefined`.
     */
    @Injectable()
    class ProgressFailingRoadmap extends InMemoryRoadmapAdapter {
      override getProgress(): Observable<never> {
        return throwError(() => new Error('progress unavailable'));
      }
    }

    /**
     * Mounts the world for a session whose id matches the fixture with a seeded streak, so the
     * store's own progress carries `currentStreak`/`maxStreak` and the HUD has something to show.
     * `seedProgress('stu-01')` is the only student with a non-zero streak (3 current, 5 best).
     */
    async function openWorldAs(
      role: string,
      studentId: string,
      roadmapClass: Type<RoadmapDataPort> = InMemoryRoadmapAdapter,
    ): Promise<ComponentFixture<HexWorldPageComponent>> {
      await TestBed.configureTestingModule({
        imports: [HexWorldPageComponent],
        providers: [
          provideRouter([]),
          provideSpanishI18n(),
          { provide: RoadmapDataPort, useClass: roadmapClass },
          { provide: InventoryDataPort, useClass: NoopInventoryPort },
          {
            provide: AuthService,
            useValue: {
              currentUser: signal({ id: studentId, role }),
              roles: computed(() => role),
            },
          },
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                queryParamMap: { get: (): string | null => null },
                paramMap: {
                  get: (key: string): string | null =>
                    key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'u1' : null,
                },
              },
            },
          },
        ],
      })
        .overrideComponent(HexWorldPageComponent, {
          set: {
            providers: [{ provide: World3dService, useValue: worldStub() }],
          },
        })
        .compileComponents();
      const fixture = TestBed.createComponent(HexWorldPageComponent);
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
      return fixture;
    }

    function flameOf(fixture: ComponentFixture<HexWorldPageComponent>): Element | null {
      return (fixture.nativeElement as HTMLElement).querySelector(
        'app-streak generic-streak-flame',
      );
    }

    it('shows the real streak of the logged-in student on the world HUD', async () => {
      const fixture = await openWorldAs('student', 'stu-01');

      const flame = flameOf(fixture);
      expect(flame).toBeTruthy();
      expect(flame?.classList.contains('inactive')).toBe(false);
      expect(flame?.textContent).toContain('3');
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-streak .streak-max')?.textContent,
      ).toBe('5');
    });

    it('keeps the flame inactive when the student has no streak yet', async () => {
      // Any student other than `stu-01` seeds a zero streak, so the HUD renders but stays dim.
      const fixture = await openWorldAs('student', 'stu-02');

      const flame = flameOf(fixture);
      expect(flame).toBeTruthy();
      expect(flame?.classList.contains('inactive')).toBe(true);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-streak .streak-max'),
      ).toBeNull();
    });

    it('does not show the streak to a teacher, whose progress is not the student’s', async () => {
      const fixture = await openWorldAs('teacher', 'stu-01');

      expect(flameOf(fixture)).toBeNull();
    });

    it('keeps the HUD alive at zero when the progress request fails, instead of breaking the world', async () => {
      const fixture = await openWorldAs('student', 'stu-01', ProgressFailingRoadmap);

      // The world still rendered (no empty/error state took over) and the streak HUD is there,
      // dimmed and without a best, exactly like when the student simply has no streak yet.
      expect(html(fixture).querySelector('.hud-progress')).toBeTruthy();
      const flame = flameOf(fixture);
      expect(flame).toBeTruthy();
      expect(flame?.classList.contains('inactive')).toBe(true);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-streak .streak-max'),
      ).toBeNull();
    });
  });
});

describe('HexWorldPageComponent — group of the student (HU-44, T-33.1)', () => {
  const GROUPS = [
    { id: 'g-1', name: '2W1' },
    { id: 'g-2', name: '2W2' },
  ];

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  /**
   * Opens the unit `u1` of the seed course for a student whose roadmap the backend filters by
   * group: it answers only when asked with `answeredGroup`, and otherwise as the real backend does
   * when no group was chosen (400 with the student's groups).
   */
  async function openUnit(
    chosenGroup: string | null,
    answeredGroup = 'g-2',
  ): Promise<{ comp: HexWorldPageComponent; navigate: MockInstance<Router['navigate']> }> {
    await TestBed.configureTestingModule({
      imports: [HexWorldPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ id: 'student-1', role: 'student' }),
            roles: computed(() => 'student'),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: { get: (): string | null => null },
              paramMap: {
                get: (key: string): string | null =>
                  key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'u1' : null,
              },
            },
          },
        },
      ],
    })
      .overrideComponent(HexWorldPageComponent, {
        set: { providers: [{ provide: World3dService, useValue: worldStub() }] },
      })
      .compileComponents();

    const port = TestBed.inject(RoadmapDataPort);
    const original = port.getRoadmap.bind(port);
    vi.spyOn(port, 'getRoadmap').mockImplementation((id: string, groupId?: string) =>
      groupId === answeredGroup
        ? original(id)
        : throwError(() => ({ status: 400, availableGroups: GROUPS })),
    );
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    // The student picked the group in the archipelago before entering the unit.
    const store = TestBed.inject(RoadmapStore);
    store.open(COURSE_SEED_ID);
    if (chosenGroup) store.selectGroup(chosenGroup);

    const fixture = TestBed.createComponent(HexWorldPageComponent);
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    return { comp: fixture.componentInstance, navigate };
  }

  it('reads the unit with the group chosen in the archipelago, so the world is found', async () => {
    const { comp, navigate } = await openUnit('g-2');

    expect(comp.missing()).toBe(false);
    expect(comp.title()).toContain('Fundamentos');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('sends a student who reached the unit without a group to the archipelago to pick one', async () => {
    const { navigate } = await openUnit(null);

    expect(navigate).toHaveBeenCalledWith(['/roadmap/play', COURSE_SEED_ID], { replaceUrl: true });
  });

  describe('camera view persistence and challenge return position', () => {
    it('initializes camera view from ThemeService and applies it when the world is ready', async () => {
      const mockWorld = worldStub();
      localStorage.setItem('educa_camera_view', 'first');

      await TestBed.configureTestingModule({
        imports: [HexWorldPageComponent],
        providers: [
          provideSpanishI18n(),
          provideRouter([]),
          { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
          { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
          {
            provide: AuthService,
            useValue: {
              currentUser: signal({ id: 'student-1', role: 'student' }),
              roles: computed(() => 'student'),
            },
          },
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                queryParamMap: { get: (): string | null => null },
                paramMap: {
                  get: (key: string): string | null =>
                    key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'u1-fundamentals' : null,
                },
              },
            },
          },
        ],
      })
        .overrideComponent(HexWorldPageComponent, {
          set: {
            providers: [{ provide: World3dService, useValue: mockWorld }],
          },
        })
        .compileComponents();

      const fixture = TestBed.createComponent(HexWorldPageComponent);
      const comp = fixture.componentInstance;

      expect(comp.view()).toBe('first');

      fixture.detectChanges();
      await settle();
      fixture.detectChanges();

      expect(mockWorld['setView']).toHaveBeenCalledWith('first');
    });

    it('restores character position from sessionStorage upon returning from a challenge', async () => {
      const mockWorld = worldStub();
      sessionStorage.setItem(
        `educa_return_pos:${COURSE_SEED_ID}:u1`,
        JSON.stringify({ x: 5, z: 10, rotY: 1.2, camYaw: -0.5 }),
      );

      await TestBed.configureTestingModule({
        imports: [HexWorldPageComponent],
        providers: [
          provideSpanishI18n(),
          provideRouter([]),
          { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
          { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
          {
            provide: AuthService,
            useValue: {
              currentUser: signal({ id: 'student-1', role: 'student' }),
              roles: computed(() => 'student'),
            },
          },
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                queryParamMap: { get: (): string | null => null },
                paramMap: {
                  get: (key: string): string | null =>
                    key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'u1-fundamentals' : null,
                },
              },
            },
          },
        ],
      })
        .overrideComponent(HexWorldPageComponent, {
          set: {
            providers: [{ provide: World3dService, useValue: mockWorld }],
          },
        })
        .compileComponents();

      const fixture = TestBed.createComponent(HexWorldPageComponent);
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();

      expect(mockWorld['placeCharacter']).toHaveBeenCalledWith(5, 10, 1.2, -0.5);
      expect(sessionStorage.getItem(`educa_return_pos:${COURSE_SEED_ID}:u1`)).toBeNull();
    });

    it('saves character pose to sessionStorage before opening a real challenge', async () => {
      const mockWorld = worldStub();
      mockWorld['characterPose'].mockReturnValue({ x: 3, z: 7, rotY: 0.5, camYaw: 1.0 });

      await TestBed.configureTestingModule({
        imports: [HexWorldPageComponent],
        providers: [
          provideSpanishI18n(),
          provideRouter([]),
          { provide: InventoryDataPort, useValue: new NoopInventoryPort() },
          { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
          {
            provide: AuthService,
            useValue: {
              currentUser: signal({ id: 'student-1', role: 'student' }),
              roles: computed(() => 'student'),
            },
          },
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                queryParamMap: { get: (): string | null => null },
                paramMap: {
                  get: (key: string): string | null =>
                    key === 'id' ? COURSE_SEED_ID : key === 'sectionId' ? 'u1-fundamentals' : null,
                },
              },
            },
          },
        ],
      })
        .overrideComponent(HexWorldPageComponent, {
          set: {
            providers: [{ provide: World3dService, useValue: mockWorld }],
          },
        })
        .compileComponents();

      const fixture = TestBed.createComponent(HexWorldPageComponent);
      const comp = fixture.componentInstance;
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();

      const attempts = TestBed.inject(ChallengeAttemptService);
      vi.spyOn(attempts, 'open').mockImplementation(() => undefined);

      const tower = comp.currentLayout()!.modules.find(m => m.moduleId === 'u1-a2')!;

      comp.openChallenge(tower, true);

      const raw = sessionStorage.getItem(`educa_return_pos:${COURSE_SEED_ID}:u1`);
      expect(raw).not.toBeNull();
      expect(JSON.parse(raw!)).toEqual({ x: 3, z: 7, rotY: 0.5, camYaw: 1.0 });
    });

    describe('pending correction polling', () => {
      beforeEach(() => vi.useFakeTimers());
      afterEach(() => vi.useRealTimers());

      const pendingAttempt = {
        state: 'PENDING_CORRECTION',
        countedAttemptId: null,
        countedScore: null,
        verdict: null,
        attemptsLeft: null,
      };

      it('refreshes a pending tower, updates its look and reloads roadmap progress once', async () => {
        const fixture = await mountWorldForFeedback();
        const comp = fixture.componentInstance;
        const tower = comp.currentLayout()!.modules.find(m => m.moduleId === 'u1-a3')!;
        vi.spyOn(comp, 'activityOf').mockReturnValue({
          id: tower.moduleId,
          type: 'practical-challenge',
          challengeId: 'challenge-1',
        } as never);
        const countedAttempt = vi.spyOn(TestBed.inject(NodeFeedbackService), 'countedAttempt');
        countedAttempt.mockReturnValueOnce(of(pendingAttempt)).mockReturnValueOnce(
          of({
            state: 'COUNTED',
            countedAttemptId: 'attempt-1',
            countedScore: 92,
            verdict: 'PASSED',
            attemptsLeft: 2,
          }),
        );
        const open = vi.spyOn(TestBed.inject(ChallengeAttemptService), 'open');
        const reload = vi.spyOn(TestBed.inject(RoadmapStore), 'reload');
        comp.nearTower.set(tower);
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(0);
        expect(countedAttempt).toHaveBeenCalledTimes(1);
        expect(comp.countedAttemptState(tower)).toBe('PENDING_CORRECTION');

        await vi.advanceTimersByTimeAsync(15_000);
        fixture.detectChanges();

        expect(countedAttempt).toHaveBeenCalledTimes(2);
        expect(comp.towerDisplayState(tower.moduleId)).toBe('passed');
        expect(html(fixture).textContent).toContain('Torre superada');
        expect(reload).toHaveBeenCalledTimes(1);
        expect(open).not.toHaveBeenCalled();
      });

      it('does no background read when no cached towers are pending', async () => {
        const fixture = await mountWorldForFeedback();
        const countedAttempt = vi.spyOn(TestBed.inject(NodeFeedbackService), 'countedAttempt');

        await vi.advanceTimersByTimeAsync(15_000);

        expect(countedAttempt).not.toHaveBeenCalled();
        fixture.destroy();
      });

      it('keeps a counted attempt with a pending verdict pending until a final verdict arrives', async () => {
        const fixture = await mountWorldForFeedback();
        const comp = fixture.componentInstance;
        const tower = comp.currentLayout()!.modules.find(m => m.moduleId === 'u1-a3')!;
        vi.spyOn(comp, 'activityOf').mockReturnValue({
          id: tower.moduleId,
          type: 'practical-challenge',
          challengeId: 'challenge-1',
        } as never);
        const countedAttempt = vi.spyOn(TestBed.inject(NodeFeedbackService), 'countedAttempt');
        countedAttempt
          .mockReturnValueOnce(of(pendingAttempt))
          .mockReturnValueOnce(
            of({
              state: 'COUNTED',
              countedAttemptId: 'attempt-1',
              countedScore: null,
              verdict: 'PENDING',
              attemptsLeft: null,
            }),
          )
          .mockReturnValueOnce(
            of({
              state: 'COUNTED',
              countedAttemptId: 'attempt-1',
              countedScore: 92,
              verdict: 'PASSED',
              attemptsLeft: 2,
            }),
          );
        const reload = vi.spyOn(TestBed.inject(RoadmapStore), 'reload');
        comp.nearTower.set(tower);
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(0);

        await vi.advanceTimersByTimeAsync(15_000);
        expect(comp.countedAttemptState(tower)).toBe('COUNTED');
        expect(comp.towerDisplayState(tower.moduleId)).toBe('pending');
        expect(reload).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(15_000);

        expect(comp.towerDisplayState(tower.moduleId)).toBe('passed');
        expect(reload).toHaveBeenCalledTimes(1);
        fixture.destroy();
      });

      it('keeps a failed background read cached and retries it on the next tick', async () => {
        const fixture = await mountWorldForFeedback();
        const comp = fixture.componentInstance;
        const tower = comp.currentLayout()!.modules.find(m => m.moduleId === 'u1-a3')!;
        vi.spyOn(comp, 'activityOf').mockReturnValue({
          id: tower.moduleId,
          type: 'theoretical-challenge',
          challengeId: 'challenge-1',
        } as never);
        const countedAttempt = vi.spyOn(TestBed.inject(NodeFeedbackService), 'countedAttempt');
        countedAttempt
          .mockReturnValueOnce(of(pendingAttempt))
          .mockReturnValueOnce(throwError(() => new Error('offline')))
          .mockReturnValueOnce(
            of({
              state: 'COUNTED',
              countedAttemptId: 'attempt-1',
              countedScore: 92,
              verdict: 'PASSED',
              attemptsLeft: 2,
            }),
          );
        comp.nearTower.set(tower);
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(0);

        await vi.advanceTimersByTimeAsync(15_000);
        expect(comp.countedAttemptState(tower)).toBe('PENDING_CORRECTION');
        expect(comp.towerDisplayState(tower.moduleId)).toBe('pending');
        await vi.advanceTimersByTimeAsync(15_000);

        expect(countedAttempt).toHaveBeenCalledTimes(3);
        expect(comp.towerDisplayState(tower.moduleId)).toBe('passed');
        fixture.destroy();
      });
    });

    it('shows pending correction instead of a start button on a not-passed practical tower', async () => {
      const fixture = await mountWorldForFeedback();
      const comp = fixture.componentInstance;
      const tower = comp.currentLayout()!.modules.find(m => m.moduleId === 'u1-a3')!;
      vi.spyOn(comp, 'activityOf').mockReturnValue({
        id: tower.moduleId,
        type: 'practical-challenge',
        challengeId: 'challenge-1',
      } as never);
      vi.spyOn(TestBed.inject(NodeFeedbackService), 'countedAttempt').mockReturnValue(
        of({
          state: 'PENDING_CORRECTION',
          countedAttemptId: null,
          countedScore: null,
          verdict: null,
          attemptsLeft: null,
        }),
      );
      const open = vi.spyOn(TestBed.inject(ChallengeAttemptService), 'open');

      comp.nearTower.set(tower);
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();

      expect(html(fixture).textContent).toContain('Esperando la corrección del docente');
      expect(html(fixture).textContent).toContain('Ver mis intentos');
      expect(html(fixture).textContent).not.toContain('Desafío ⚔️');
      expect(html(fixture).querySelector('[role="status"]')).not.toBeNull();
      expect(open).not.toHaveBeenCalled();
    });

    it('keeps the start button available when counted-attempt prefetch fails', async () => {
      const fixture = await mountWorldForFeedback();
      const comp = fixture.componentInstance;
      const tower = comp.currentLayout()!.modules.find(m => m.moduleId === 'u1-a3')!;
      vi.spyOn(comp, 'activityOf').mockReturnValue({
        id: tower.moduleId,
        type: 'practical-challenge',
        challengeId: 'challenge-1',
      } as never);
      vi.spyOn(TestBed.inject(NodeFeedbackService), 'countedAttempt').mockReturnValue(
        throwError(() => new Error('offline')),
      );

      comp.nearTower.set(tower);
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();

      expect(html(fixture).textContent).toContain('Desafío ⚔️');
      expect(html(fixture).textContent).not.toContain('Esperando la corrección del docente');
    });

    it('retries counted-attempt prefetch after a transient failure on re-approach', async () => {
      const fixture = await mountWorldForFeedback();
      const comp = fixture.componentInstance;
      const tower = comp.currentLayout()!.modules.find(m => m.moduleId === 'u1-a3')!;
      vi.spyOn(comp, 'activityOf').mockReturnValue({
        id: tower.moduleId,
        type: 'practical-challenge',
        challengeId: 'challenge-1',
      } as never);
      const read = vi.spyOn(TestBed.inject(NodeFeedbackService), 'countedAttempt');
      read.mockReturnValueOnce(throwError(() => new Error('offline'))).mockReturnValueOnce(
        of({
          state: 'COUNTED',
          countedAttemptId: 'attempt-1',
          countedScore: 92,
          verdict: 'PASSED',
          attemptsLeft: 1,
        }),
      );

      comp.nearTower.set(tower);
      fixture.detectChanges();
      await settle();
      comp.nearTower.set(null);
      fixture.detectChanges();
      comp.nearTower.set(tower);
      fixture.detectChanges();
      await settle();

      expect(read).toHaveBeenCalledTimes(2);
      expect(comp.towerDisplayState(tower.moduleId)).toBe('passed');
      fixture.destroy();
    });

    it('silently falls back to the current start button when theoretical count lookup fails', async () => {
      const fixture = await mountWorldForFeedback();
      const comp = fixture.componentInstance;
      const tower = comp.currentLayout()!.modules.find(m => m.moduleId === 'u1-a3')!;
      vi.spyOn(comp, 'activityOf').mockReturnValue({
        id: tower.moduleId,
        type: 'theoretical-challenge',
        challengeId: 'challenge-1',
      } as never);
      vi.spyOn(TestBed.inject(NodeFeedbackService), 'countedAttempt').mockReturnValue(
        throwError(() => new Error('offline')),
      );

      comp.nearTower.set(tower);
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();

      expect(comp.towerDisplayState(tower.moduleId)).toBe('normal');
      expect(html(fixture).textContent).toContain('Desafío ⚔️');
      expect(html(fixture).textContent).not.toContain('Desaprobado');
    });

    it('shows and opens a theoretical Motor-passed review without marking the Roadmap node complete', async () => {
      const fixture = await mountWorldForFeedback();
      const comp = fixture.componentInstance;
      const tower = comp.currentLayout()!.modules.find(m => m.moduleId === 'u1-a3')!;
      vi.spyOn(comp, 'activityOf').mockReturnValue({
        id: tower.moduleId,
        type: 'theoretical-challenge',
        challengeId: 'challenge-1',
      } as never);
      vi.spyOn(TestBed.inject(NodeFeedbackService), 'countedAttempt').mockReturnValue(
        of({
          state: 'COUNTED',
          countedAttemptId: 'attempt-1',
          countedScore: 92,
          verdict: 'PASSED',
          attemptsLeft: 2,
        }),
      );
      const open = vi.spyOn(TestBed.inject(ChallengeAttemptService), 'open');
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      comp.nearTower.set(tower);
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();

      expect(comp.towerPassed(tower.moduleId)).toBe(false);
      expect(comp.towerDisplayState(tower.moduleId)).toBe('passed');
      expect(html(fixture).textContent).toContain('Torre superada');
      const review = [...html(fixture).querySelectorAll('generic-button')].find(button =>
        button.textContent?.includes('Ver revisión'),
      );
      expect(review).toBeDefined();
      comp.viewTheoreticalReview(tower);
      expect(navigate).toHaveBeenCalledWith([
        '/challenges/theoretical/attempts',
        'attempt-1',
        'review',
      ]);
      expect(open).not.toHaveBeenCalled();
    });

    it('disables retry when a theoretical counted failure has no attempts left', async () => {
      const fixture = await mountWorldForFeedback();
      const comp = fixture.componentInstance;
      const tower = comp.currentLayout()!.modules.find(m => m.moduleId === 'u1-a3')!;
      vi.spyOn(comp, 'activityOf').mockReturnValue({
        id: tower.moduleId,
        type: 'theoretical-challenge',
        challengeId: 'challenge-1',
      } as never);
      vi.spyOn(TestBed.inject(NodeFeedbackService), 'countedAttempt').mockReturnValue(
        of({
          state: 'COUNTED',
          countedAttemptId: 'attempt-1',
          countedScore: 48,
          verdict: 'FAILED',
          attemptsLeft: 0,
        }),
      );
      const open = vi.spyOn(TestBed.inject(ChallengeAttemptService), 'open');

      comp.nearTower.set(tower);
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();

      expect(html(fixture).textContent).toContain('Desaprobado · nota 48');
      expect(html(fixture).textContent).toContain('Sin intentos disponibles');
      const disabled = [...html(fixture).querySelectorAll('generic-button')].find(button =>
        button.textContent?.includes('Desafío ⚔️'),
      );
      expect(disabled?.querySelector('button')?.disabled).toBe(true);
      disabled?.querySelector('button')?.click();
      expect(open).not.toHaveBeenCalled();
    });

    it('retries a theoretical counted failure while attempts remain', async () => {
      const fixture = await mountWorldForFeedback();
      const comp = fixture.componentInstance;
      const tower = comp.currentLayout()!.modules.find(m => m.moduleId === 'u1-a3')!;
      vi.spyOn(comp, 'activityOf').mockReturnValue({
        id: tower.moduleId,
        type: 'theoretical-challenge',
        challengeId: 'challenge-1',
      } as never);
      vi.spyOn(TestBed.inject(NodeFeedbackService), 'countedAttempt').mockReturnValue(
        of({
          state: 'COUNTED',
          countedAttemptId: 'attempt-1',
          countedScore: 48,
          verdict: 'FAILED',
          attemptsLeft: 2,
        }),
      );
      vi.spyOn(comp, 'canChallenge').mockReturnValue(true);
      const open = vi
        .spyOn(TestBed.inject(ChallengeAttemptService), 'open')
        .mockImplementation(() => undefined);

      comp.nearTower.set(tower);
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();

      const retry = [...html(fixture).querySelectorAll('generic-button')].find(button =>
        button.textContent?.includes('Repetir'),
      );
      expect(retry?.querySelector('button')?.disabled).toBe(false);
      retry?.querySelector('button')?.click();
      expect(open).toHaveBeenCalled();
    });

    it('navigates to all attempts without opening a challenge attempt', async () => {
      const fixture = await mountWorldForFeedback();
      const comp = fixture.componentInstance;
      const attempts = TestBed.inject(ChallengeAttemptService);
      const openSpy = vi.spyOn(attempts, 'open').mockImplementation(() => undefined);
      const router = TestBed.inject(Router);
      const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      comp.viewAttempts();

      expect(navigateSpy).toHaveBeenCalledWith(['/attempts']);
      expect(openSpy).not.toHaveBeenCalled();
    });

    it('routes the NPC attempts choice to the attempt list even for a failed practical', async () => {
      const fixture = await mountWorldForFeedback();
      const comp = fixture.componentInstance;
      const tower = comp.currentLayout()!.modules.find(m => m.moduleId === 'u1-a3')!;
      const npc = comp.currentLayout()!.npcs.find(item => item.moduleId === tower.moduleId)!;
      vi.spyOn(comp, 'towerDisplayState').mockReturnValue('failed');
      vi.spyOn(comp, 'activityOf').mockReturnValue({
        id: tower.moduleId,
        type: 'practical-challenge',
        challengeId: 'challenge-1',
      } as never);
      const attempts = vi.spyOn(comp, 'viewAttempts').mockImplementation(() => undefined);
      const feedback = vi.spyOn(comp, 'viewFeedback').mockResolvedValue();
      const internal = comp as unknown as {
        talk: { set(value: { npc: NpcSpot; step: number }): void };
        onTalkChoice(id: string): void;
      };
      internal.talk.set({ npc, step: 2 });

      internal.onTalkChoice('attempts');

      expect(attempts).toHaveBeenCalledOnce();
      expect(feedback).not.toHaveBeenCalled();
      fixture.destroy();
    });

    it('shows three available findings and a no-historical-reference result', async () => {
      const fixture = await mountWorldForFeedback();
      const comp = fixture.componentInstance;
      const tower = { moduleId: 'tower-1', title: 'Práctica' } as ModulePlaced;
      comp.feedback.set({
        tower,
        status: 'ready',
        counted: {
          state: 'COUNTED',
          countedAttemptId: 'attempt-1',
          countedScore: 82,
          verdict: 'PASSED',
          attemptsLeft: 1,
        },
        summary: {
          feedbackState: 'AVAILABLE',
          summaryItems: [1, 2, 3, 4].map(n => ({
            severity: 'warning',
            message: `Hallazgo ${n}`,
            code: null,
            file: null,
            line: null,
          })),
        },
      });
      fixture.detectChanges();
      const ready = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(ready).toContain('Hallazgo 1');
      expect(ready).toContain('Hallazgo 3');
      expect(ready).not.toContain('Hallazgo 4');

      comp.feedback.set({
        tower,
        status: 'ready',
        counted: {
          state: 'NO_HISTORICAL_REFERENCE',
          countedAttemptId: null,
          countedScore: null,
          verdict: null,
          attemptsLeft: null,
        },
      });
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain(
        'Resultado no disponible',
      );
      expect(comp.feedbackStateKey('FUTURE_BACKEND_STATE')).toBe(
        'hexWorld.feedback.state.NO_HISTORICAL_REFERENCE',
      );
      expect(comp.feedbackVerdictKey('UNKNOWN')).toBe(
        'hexWorld.feedback.state.NO_HISTORICAL_REFERENCE',
      );
    });

    it('includes challenge and course context when opening the full practical review', async () => {
      const fixture = await mountWorldForFeedback();
      const comp = fixture.componentInstance;
      const tower = { moduleId: 'tower-1', title: 'Práctica' } as ModulePlaced;
      vi.spyOn(comp, 'activityOf').mockReturnValue({
        id: tower.moduleId,
        type: 'practical-challenge',
        challengeId: 'challenge-1',
      } as never);
      comp.feedback.set({
        tower,
        status: 'ready',
        counted: {
          state: 'COUNTED',
          countedAttemptId: 'attempt-1',
          countedScore: 82,
          verdict: 'PASSED',
          attemptsLeft: 1,
        },
      });
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      comp.openReview();

      expect(navigate).toHaveBeenCalledWith(['/attempts', 'attempt-1', 'review'], {
        queryParams: { challengeId: 'challenge-1', courseId: comp.aid() },
      });
      fixture.destroy();
    });

    it('keeps a failed feedback read in an error state without opening an attempt', async () => {
      const fixture = await mountWorldForFeedback();
      const comp = fixture.componentInstance;
      vi.spyOn(comp, 'activityOf').mockReturnValue({
        id: 'tower-1',
        type: 'practical-challenge',
        challengeId: 'challenge-1',
      } as never);
      vi.spyOn(TestBed.inject(NodeFeedbackService), 'countedAttempt').mockReturnValue(
        throwError(() => new Error('offline')),
      );
      const openSpy = vi
        .spyOn(TestBed.inject(ChallengeAttemptService), 'open')
        .mockImplementation(() => undefined);

      await comp.viewFeedback({ moduleId: 'tower-1', title: 'Práctica' } as ModulePlaced);
      fixture.detectChanges();

      expect(comp.feedback()?.status).toBe('error');
      expect((fixture.nativeElement as HTMLElement).textContent).toContain(
        'No se pudo cargar el feedback.',
      );
      expect(openSpy).not.toHaveBeenCalled();
    });
  });
});
