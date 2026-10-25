import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n, spanishI18n } from '../../../../../core/i18n/i18n-testing';

import { LaunchBriefChip, LaunchHeroComponent } from './launch-hero.component';

const CHIPS: readonly LaunchBriefChip[] = [
  { label: 'Java', tone: 'neutral' },
  { label: 'Básico', tone: 'success' },
];

describe('LaunchHeroComponent', () => {
  const i18n = spanishI18n();
  let fixture: ComponentFixture<LaunchHeroComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchHeroComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(LaunchHeroComponent);
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function heading(): Element | null {
    return host().querySelector('h1');
  }

  it('uses the challenge title as the page heading, after the eyebrow and before the guidance', () => {
    fixture.componentRef.setInput('heading', 'Suma de números pares');
    fixture.detectChanges();

    expect(heading()?.textContent?.trim()).toBe('Suma de números pares');
    expect(host().querySelector('.hero-eyebrow')?.textContent).toContain(
      i18n.t('attemptLaunch.eyebrow'),
    );
    expect(host().querySelector('.launch-intro')?.textContent).toContain(
      i18n.t('attemptLaunch.guideIntro'),
    );
  });

  it('leaves the desktop guidance out when it does not apply', () => {
    fixture.componentRef.setInput('heading', 'Encontrá el bug');
    fixture.componentRef.setInput('showIntro', false);
    fixture.detectChanges();

    expect(heading()?.textContent?.trim()).toBe('Encontrá el bug');
    expect(host().querySelector('.launch-intro')).toBeNull();
  });

  it('holds the title with a skeleton and a readable name while it loads', () => {
    fixture.componentRef.setInput('titleLoading', true);
    fixture.detectChanges();

    expect(heading()?.querySelector('generic-skeleton')).not.toBeNull();
    expect(heading()?.textContent).toContain(i18n.t('attemptLaunch.title'));
  });

  it('shows the challenge facts as chips', () => {
    fixture.componentRef.setInput('chips', CHIPS);
    fixture.detectChanges();

    const chips = Array.from(host().querySelectorAll('.brief-chips li'));
    expect(chips.map(chip => chip.textContent?.trim())).toEqual(['Java', 'Básico']);
  });

  it('shows chip skeletons while the facts load', () => {
    fixture.componentRef.setInput('chipsLoading', true);
    fixture.detectChanges();

    expect(host().querySelector('[data-testid="chips-loading"]')).not.toBeNull();
    expect(host().querySelectorAll('generic-badge').length).toBe(0);
  });

  it('omits the chips row when there are no facts', () => {
    fixture.detectChanges();

    expect(host().querySelector('.brief-chips')).toBeNull();
  });

  it('leads back to the courses, and to the unit only when it is known', () => {
    const picked: string[] = [];
    fixture.componentInstance.trailClick.subscribe(step => picked.push(step));
    fixture.detectChanges();
    const crumbs = (): string[] =>
      Array.from(host().querySelectorAll('generic-breadcrumb button')).map(
        crumb => crumb.textContent?.trim() ?? '',
      );

    expect(crumbs()).toEqual([i18n.t('attemptLaunch.breadcrumb.courses')]);
    expect(host().querySelector('[aria-current="page"]')?.textContent?.trim()).toBe(
      i18n.t('attemptLaunch.breadcrumb.current'),
    );

    fixture.componentRef.setInput('hasRoadmap', true);
    fixture.detectChanges();
    expect(crumbs()).toEqual([
      i18n.t('attemptLaunch.breadcrumb.courses'),
      i18n.t('attemptLaunch.breadcrumb.roadmap'),
    ]);
    host().querySelectorAll<HTMLButtonElement>('generic-breadcrumb button')[1]?.click();
    host().querySelectorAll<HTMLButtonElement>('generic-breadcrumb button')[0]?.click();
    expect(picked).toEqual(['roadmap', 'courses']);
  });

  it('keeps the tile out of the accessibility tree', () => {
    fixture.detectChanges();

    expect(host().querySelector('.hero-tile')?.getAttribute('aria-hidden')).toBe('true');
  });
});
