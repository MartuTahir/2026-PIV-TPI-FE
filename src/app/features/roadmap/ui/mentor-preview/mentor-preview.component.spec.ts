import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AvatarModularService } from '../../engine/avatar-modular.service';
import { DEFAULT_MENTOR_LOOK } from '../../domain/npc/mentor-look';
import { MentorPreviewComponent } from './mentor-preview.component';

describe('MentorPreviewComponent (T-69.2)', () => {
  it('describes the guide for screen readers and explains a missing WebGL', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: AvatarModularService, useValue: { buildAvatar: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(MentorPreviewComponent);
    fixture.componentRef.setInput('look', DEFAULT_MENTOR_LOOK);
    fixture.componentRef.setInput('name', 'Marta');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const canvas = el.querySelector('canvas');
    expect(canvas?.getAttribute('role')).toBe('img');
    expect(canvas?.getAttribute('aria-label')).toBe('Vista previa de Marta');
    // The test browser has no WebGL: the page says so instead of a blank box
    expect(el.textContent).toContain('no puede mostrar la vista previa 3D');
    fixture.destroy();
  });
});
