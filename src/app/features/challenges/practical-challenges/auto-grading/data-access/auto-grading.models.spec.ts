import { GradingProfilesWire, mapGradingProfiles } from './auto-grading.models';

describe('mapGradingProfiles', () => {
  it('maps wire response to domain models preserving null desktopToolchainImage and transforming snake_case to camelCase', () => {
    const wire: GradingProfilesWire = {
      profiles: [
        {
          id: 'java21-junit',
          display_name: 'Java 21 + JUnit 5',
          image: 'ghcr.io/lautarogperez/ms-sandbox-java21-runner@sha256:ebc3...',
          desktop_toolchain_image: null,
          card_types: [
            {
              id: 'methods',
              label: 'Métodos específicos de una clase',
              selectors: [
                {
                  field: 'classes',
                  label: 'Clase',
                  format: 'java-binary-name',
                  min: 1,
                  max: 1,
                },
                {
                  field: 'methods',
                  label: 'Métodos',
                  format: 'java-identifier',
                  min: 1,
                  max: 100,
                },
              ],
            },
            {
              id: 'class',
              label: 'Clase completa',
              selectors: [
                {
                  field: 'classes',
                  label: 'Clase',
                  format: 'java-binary-name',
                  min: 1,
                  max: 1,
                },
              ],
            },
          ],
          limits: {
            default_timeout_sec: 120,
            max_timeout_sec: 120,
            timeout_options_sec: [10, 20, 30, 60, 120],
            default_memory_mb: 1024,
            max_memory_mb: 1024,
            memory_options_mb: [256, 512, 1024],
          },
        },
      ],
    };

    const domain = mapGradingProfiles(wire);

    expect(domain).toEqual([
      {
        id: 'java21-junit',
        displayName: 'Java 21 + JUnit 5',
        image: 'ghcr.io/lautarogperez/ms-sandbox-java21-runner@sha256:ebc3...',
        desktopToolchainImage: null,
        cardTypes: [
          {
            id: 'methods',
            label: 'Métodos específicos de una clase',
            selectors: [
              {
                field: 'classes',
                label: 'Clase',
                format: 'java-binary-name',
                min: 1,
                max: 1,
              },
              {
                field: 'methods',
                label: 'Métodos',
                format: 'java-identifier',
                min: 1,
                max: 100,
              },
            ],
          },
          {
            id: 'class',
            label: 'Clase completa',
            selectors: [
              {
                field: 'classes',
                label: 'Clase',
                format: 'java-binary-name',
                min: 1,
                max: 1,
              },
            ],
          },
        ],
        limits: {
          defaultTimeoutSec: 120,
          maxTimeoutSec: 120,
          timeoutOptionsSec: [10, 20, 30, 60, 120],
          defaultMemoryMb: 1024,
          maxMemoryMb: 1024,
          memoryOptionsMb: [256, 512, 1024],
        },
      },
    ]);
  });

  it('handles empty profiles list', () => {
    const wire: GradingProfilesWire = {
      profiles: [],
    };

    const domain = mapGradingProfiles(wire);

    expect(domain).toEqual([]);
  });

  it('maps string desktop_toolchain_image when present', () => {
    const wire: GradingProfilesWire = {
      profiles: [
        {
          id: 'custom-runner',
          display_name: 'Custom Runner',
          image: 'custom-image:latest',
          desktop_toolchain_image: 'toolchain-image:v1',
          card_types: [],
          limits: {
            default_timeout_sec: 60,
            max_timeout_sec: 120,
            timeout_options_sec: [30, 60],
            default_memory_mb: 512,
            max_memory_mb: 1024,
            memory_options_mb: [512],
          },
        },
      ],
    };

    const domain = mapGradingProfiles(wire);

    expect(domain[0].desktopToolchainImage).toBe('toolchain-image:v1');
  });

  it('guards missing limits and options without throwing', () => {
    const wireWithMissingLimits = {
      profiles: [
        {
          id: 'unguarded-profile',
          display_name: 'Unguarded Profile',
          image: 'img',
          desktop_toolchain_image: null,
          card_types: [],
          limits: undefined,
        },
      ],
    } as unknown as GradingProfilesWire;

    expect(() => mapGradingProfiles(wireWithMissingLimits)).not.toThrow();
    const mapped = mapGradingProfiles(wireWithMissingLimits);
    expect(mapped[0].limits).toEqual({
      defaultTimeoutSec: 0,
      maxTimeoutSec: 0,
      timeoutOptionsSec: [],
      defaultMemoryMb: 0,
      maxMemoryMb: 0,
      memoryOptionsMb: [],
    });
  });
});
