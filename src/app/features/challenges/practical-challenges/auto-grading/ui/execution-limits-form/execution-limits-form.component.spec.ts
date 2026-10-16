import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { GradingProfile } from '../../data-access/auto-grading.models';
import { ExecutionLimitsFormComponent } from './execution-limits-form.component';

const MOCK_PROFILES: readonly GradingProfile[] = [
  {
    id: 'java21-junit',
    displayName: 'Java 21 + JUnit 5',
    image: 'ghcr.io/example/java21-runner@sha256:1234',
    desktopToolchainImage: null,
    cardTypes: [],
    limits: {
      defaultTimeoutSec: 120,
      maxTimeoutSec: 120,
      timeoutOptionsSec: [30, 60, 120],
      defaultMemoryMb: 1024,
      maxMemoryMb: 1024,
      memoryOptionsMb: [256, 512, 1024],
    },
  },
  {
    id: 'python3-pytest',
    displayName: 'Python 3.12 + PyTest',
    image: 'ghcr.io/example/python-runner@sha256:5678',
    desktopToolchainImage: null,
    cardTypes: [],
    limits: {
      defaultTimeoutSec: 60,
      maxTimeoutSec: 60,
      timeoutOptionsSec: [15, 30, 60],
      defaultMemoryMb: 512,
      maxMemoryMb: 512,
      memoryOptionsMb: [128, 256, 512],
    },
  },
];

describe('ExecutionLimitsFormComponent', () => {
  let fixture: ComponentFixture<ExecutionLimitsFormComponent>;
  let component: ExecutionLimitsFormComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ExecutionLimitsFormComponent],
      providers: [
        provideFakeI18n({
          'autoGrading.profile': 'Perfil de ejecución',
          'autoGrading.profilePlaceholder': 'Seleccionar un perfil',
          'autoGrading.image': 'Imagen base',
        }),
      ],
    });

    fixture = TestBed.createComponent(ExecutionLimitsFormComponent);
    component = fixture.componentInstance;
  });

  describe('T2: profile selector', () => {
    it('renders the GenericSelect with options mapped from profiles input', () => {
      fixture.componentRef.setInput('profiles', MOCK_PROFILES);
      fixture.componentRef.setInput('selectedProfileId', 'java21-junit');
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      const selectEl = host.querySelector<HTMLSelectElement>('generic-select select');
      expect(selectEl).not.toBeNull();

      const options = Array.from(selectEl?.options ?? []);
      // options include placeholder plus mapped profiles
      const profileOptions = options.filter(opt => opt.value !== '');
      expect(profileOptions.map(opt => opt.value)).toEqual(['java21-junit', 'python3-pytest']);
      expect(profileOptions.map(opt => opt.text.trim())).toEqual([
        'Java 21 + JUnit 5',
        'Python 3.12 + PyTest',
      ]);
    });

    it('sets the select value to selectedProfileId', () => {
      fixture.componentRef.setInput('profiles', MOCK_PROFILES);
      fixture.componentRef.setInput('selectedProfileId', 'python3-pytest');
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      const selectEl = host.querySelector<HTMLSelectElement>('generic-select select');
      expect(selectEl?.value).toBe('python3-pytest');
    });

    it('emits profileChange when a new profile is selected', () => {
      fixture.componentRef.setInput('profiles', MOCK_PROFILES);
      fixture.componentRef.setInput('selectedProfileId', 'java21-junit');
      fixture.detectChanges();

      let emittedId: string | null = null;
      component.profileChange.subscribe((id: string) => {
        emittedId = id;
      });

      const host = fixture.nativeElement as HTMLElement;
      const selectEl = host.querySelector<HTMLSelectElement>('generic-select select');
      expect(selectEl).not.toBeNull();
      if (selectEl) {
        selectEl.value = 'python3-pytest';
        selectEl.dispatchEvent(new Event('change'));
        fixture.detectChanges();
      }

      expect(emittedId).toBe('python3-pytest');
    });
  });

  describe('T3: read-only image text', () => {
    it('renders the image digest when an image is provided', () => {
      fixture.componentRef.setInput('image', 'ghcr.io/example/java21-runner@sha256:1234');
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      const imageContainer = host.querySelector('.execution-limits-form-image-value');
      expect(imageContainer).not.toBeNull();
      expect(imageContainer?.textContent?.trim()).toBe('ghcr.io/example/java21-runner@sha256:1234');
    });

    it('renders the placeholder when image is null', () => {
      fixture.componentRef.setInput('image', null);
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      const imageContainer = host.querySelector('.execution-limits-form-image-value');
      expect(imageContainer).not.toBeNull();
      expect(imageContainer?.textContent?.trim()).toBe('—');
    });

    it('associates the translated label with the image value', () => {
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      const label = host.querySelector('#profile-image-label');
      expect(label?.textContent?.trim()).toBe('Imagen base');

      const imageContainer = host.querySelector('.execution-limits-form-image-value');
      expect(imageContainer?.getAttribute('aria-labelledby')).toBe('profile-image-label');
    });
  });
});
