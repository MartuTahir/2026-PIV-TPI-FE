// @vitest-environment jsdom
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // already initialized
}

vi.mock('../../../features/harbor/ui/harbor-avatar-hud/harbor-avatar-hud.component', async () => {
  const { Component: C, input: inp, model: mdl, output: out } = await import('@angular/core');
  @C({
    standalone: true,
    selector: 'app-harbor-avatar-hud',
    template: '<div data-testid="harbor-avatar-hud"></div>',
  })
  class MockHarborAvatarHudComponent {
    embedded = inp(false);
    config = inp<unknown>(null);
    showDialogues = inp(false);
    dialogues = mdl<string[]>([]);
    configChange = out<unknown>();
    ready = out<void>();
    categoryFocus = out<string>();
  }
  return { HarborAvatarHudComponent: MockHarborAvatarHudComponent };
});

vi.mock('../../../features/roadmap/ui/mentor-preview/mentor-preview.component', async () => {
  const { Component: C, input: inp } = await import('@angular/core');
  @C({
    standalone: true,
    selector: 'app-mentor-preview',
    template: '<div data-testid="harbor-avatar-preview"></div>',
  })
  class MockMentorPreviewComponent {
    name = inp<string>('');
    avatarConfig = inp<unknown>(null);
    companion = inp<string | null>(null);
    framing = inp<number | null>(null);
  }
  return { MentorPreviewComponent: MockMentorPreviewComponent };
});

import { AuthService } from '../../auth/auth.service';
import { provideSpanishI18n } from '../../i18n/i18n-testing';
import {
  type AvatarModularConfig,
  sanitizeModularConfig,
} from '../../../features/harbor/data-access/avatar-config';
import { AvatarModularService } from '../../../features/harbor/data-access/avatar-modular.service';
import { ProfessorCharacterService } from '../../../features/roadmap/data-access/professor-character/professor-character.service';
import { CharacterModalComponent } from './character-modal.component';

describe('CharacterModalComponent', () => {
  let fixture: ComponentFixture<CharacterModalComponent>;
  let component: CharacterModalComponent;

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  const mockAvatarService = {
    read: vi.fn(() => sanitizeModularConfig(null)),
    load: vi.fn(() => Promise.resolve()),
    save: vi.fn((cfg: AvatarModularConfig) => sanitizeModularConfig(cfg)),
    flush: vi.fn(),
  };

  const mockProfessorService = {
    getMyCharacter: vi.fn(() =>
      of({
        professorId: 'p-1',
        professorName: 'Profesor Tpi',
        avatar: null,
        dialogues: ['Hola, soy Profesor Tpi'],
      }),
    ),
    saveMyCharacter: vi.fn((avatar: AvatarModularConfig, dialogues: string[]) =>
      of({
        professorId: 'p-1',
        professorName: 'Profesor Tpi',
        avatar,
        dialogues,
      }),
    ),
    getCourseProfessors: vi.fn(() => of([])),
  };

  const mockAuthService = {
    currentUser: signal({
      firstName: 'Profesor',
      lastName: 'Tpi',
    }),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    mockAvatarService.read.mockReturnValue(sanitizeModularConfig(null));
    mockAvatarService.save.mockImplementation((cfg: AvatarModularConfig) =>
      sanitizeModularConfig(cfg),
    );
    mockProfessorService.getMyCharacter.mockReturnValue(
      of({
        professorId: 'p-1',
        professorName: 'Profesor Tpi',
        avatar: null,
        dialogues: ['Hola, soy Profesor Tpi'],
      }),
    );
    mockProfessorService.saveMyCharacter.mockImplementation((avatar, dialogues) =>
      of({
        professorId: 'p-1',
        professorName: 'Profesor Tpi',
        avatar,
        dialogues,
      }),
    );

    await TestBed.configureTestingModule({
      imports: [CharacterModalComponent],
      providers: [
        provideSpanishI18n(),
        { provide: AvatarModularService, useValue: mockAvatarService },
        { provide: ProfessorCharacterService, useValue: mockProfessorService },
        { provide: AuthService, useValue: mockAuthService },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(CharacterModalComponent);
    component = fixture.componentInstance;
  });

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const dialog = (): HTMLElement | null => root().querySelector('[role="dialog"]');

  it('remains closed when open is false', () => {
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();

    expect(dialog()).toBeNull();
  });

  it('renders avatar hud and preview when open is true', async () => {
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root().querySelector('app-harbor-avatar-hud')).not.toBeNull();
    expect(root().querySelector('app-mentor-preview')).not.toBeNull();
    expect(mockAvatarService.load).toHaveBeenCalled();
  });

  it('disables save button when pristine, enables when dirty, and saves properly', async () => {
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const saveBtn = root().querySelectorAll<HTMLButtonElement>('.character-modal-footer button')[1];
    expect(saveBtn).toBeDefined();
    expect(saveBtn?.disabled).toBe(true);

    // Simulate changing an option
    const modifiedConfig: AvatarModularConfig = {
      ...sanitizeModularConfig(null),
      characterClass: 'Mage',
    };
    const hud = root().querySelector('app-harbor-avatar-hud');
    expect(hud).not.toBeNull();

    // Directly test dirty state through updateDraft / component api
    const avatarChangedSpy = vi.fn();
    component.avatarChanged.subscribe(avatarChangedSpy);

    // Call updateDraft directly
    (component as unknown as { updateDraft: (c: AvatarModularConfig) => void }).updateDraft(
      modifiedConfig,
    );
    fixture.detectChanges();

    expect(component.dirty()).toBe(true);
    expect(saveBtn?.disabled).toBe(false);

    // Click save
    saveBtn?.click();
    fixture.detectChanges();

    expect(mockAvatarService.save).toHaveBeenCalledWith(modifiedConfig);
    expect(mockAvatarService.flush).toHaveBeenCalled();
    expect(mockProfessorService.saveMyCharacter).toHaveBeenCalledWith(modifiedConfig, [
      'Hola, soy Profesor Tpi',
    ]);
    expect(avatarChangedSpy).toHaveBeenCalled();
    expect(component.dirty()).toBe(false);
    expect(root().querySelector('.character-modal-applied')?.textContent).toContain(
      'Avatar actualizado',
    );
  });

  it('marks modal dirty when dialogues change and saves dialogues', async () => {
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const saveBtn = root().querySelectorAll<HTMLButtonElement>('.character-modal-footer button')[1];
    expect(saveBtn?.disabled).toBe(true);

    (component as unknown as { updateDialogues: (d: string[]) => void }).updateDialogues([
      'Hola clase',
      'Recuerden hacer la entrega',
    ]);
    fixture.detectChanges();

    expect(component.dirty()).toBe(true);
    expect(saveBtn?.disabled).toBe(false);

    saveBtn?.click();
    fixture.detectChanges();

    expect(mockProfessorService.saveMyCharacter).toHaveBeenCalledWith(expect.anything(), [
      'Hola clase',
      'Recuerden hacer la entrega',
    ]);
    expect(component.dirty()).toBe(false);
  });

  it('closes and resets draft on close', async () => {
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    await fixture.whenStable();

    component.close();
    fixture.detectChanges();

    expect(component.open()).toBe(false);
  });

  it('handles modal open change events properly', () => {
    component.handleOpenChange(true);
    expect(component.open()).toBe(true);

    component.handleOpenChange(false);
    expect(component.open()).toBe(false);
  });

  it('computes user display name for character preview', () => {
    const computedName = (component as unknown as { name: () => string }).name();
    expect(computedName).toBe('Profesor Tpi');
  });
});
