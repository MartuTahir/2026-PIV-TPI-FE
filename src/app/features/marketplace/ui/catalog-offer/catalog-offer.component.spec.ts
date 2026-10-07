import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CourseCatalogManageOffer } from '../../data-access/catalog-manage.models';
import { OfferPublicationState } from '../../data-access/offer-publication';
import { CatalogOfferComponent } from './catalog-offer.component';
import { toCatalogOfferView } from './catalog-offer-view';

const OFFER: CourseCatalogManageOffer = {
  id: 7,
  courseId: 'C1',
  templateId: 'shield',
  itemType: 'SHIELD',
  customName: 'Escudo Arcano',
  coinPrice: 350,
  totalStock: 10,
  availableStock: 4,
  unitsSold: 6,
  itemValidityDays: 7,
  active: true,
  configuration: { itemType: 'SHIELD', charges: 2, applicableChallenges: 'ALL' },
  effectSummary: 'Absorbe un fallo.',
};

describe('CatalogOfferComponent', () => {
  let fixture: ComponentFixture<CatalogOfferComponent>;

  function render(
    state: OfferPublicationState = 'ACTIVE',
    inputs: Record<string, unknown> = {},
  ): HTMLElement {
    fixture = TestBed.createComponent(CatalogOfferComponent);
    fixture.componentRef.setInput('offer', toCatalogOfferView(OFFER, state));
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function button(root: HTMLElement, label: string): HTMLButtonElement | undefined {
    return Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(candidate =>
      candidate.textContent?.trim().startsWith(label),
    );
  }

  beforeEach(() =>
    TestBed.configureTestingModule({ imports: [CatalogOfferComponent] }).compileComponents(),
  );

  describe('cards view', () => {
    it('draws the kit offer card with the offer facts', () => {
      const root = render();

      expect(root.querySelector('generic-offer-card')).not.toBeNull();
      const text = root.textContent ?? '';
      expect(text).toContain('Escudo Arcano');
      expect(text).toContain('Escudo');
      expect(text).toContain('Absorbe un fallo.');
      expect(text).toContain('350');
      expect(text).toContain('4 de 10 disponibles');
      expect(text).toContain('6 vendidas');
      expect(text).toContain('Vence a los 7 días');
      expect(text).toContain('Activa');
      expect(root.querySelector('generic-item-icon')).not.toBeNull();
    });
  });

  describe('list view', () => {
    it('draws one compact row with the same content', () => {
      const root = render('ACTIVE', { view: 'list' });

      expect(root.querySelector('generic-offer-card')).toBeNull();
      expect(root.querySelector('.row')).not.toBeNull();
      const text = root.textContent ?? '';
      expect(text).toContain('Escudo Arcano');
      expect(text).toContain('Absorbe un fallo.');
      expect(text).toContain('350');
      expect(text).toContain('4 de 10 disponibles');
      expect(text).toContain('6 vendidas');
      expect(text).toContain('Vence a los 7 días');
      expect(text).toContain('Pausar');
    });

    it('leaves the validity line out when the offer does not expire', () => {
      fixture = TestBed.createComponent(CatalogOfferComponent);
      fixture.componentRef.setInput(
        'offer',
        toCatalogOfferView({ ...OFFER, itemValidityDays: undefined }, 'ACTIVE'),
      );
      fixture.componentRef.setInput('view', 'list');
      fixture.detectChanges();

      const row = fixture.nativeElement as HTMLElement;
      expect(row.querySelectorAll('.row dd').length).toBe(3);
      expect(row.querySelector('.row .validity')).toBeNull();
    });
  });

  for (const view of ['cards', 'list'] as const) {
    describe(`actions in the ${view} view`, () => {
      it('pauses an active offer and activates a paused one', () => {
        expect(button(render('ACTIVE', { view }), 'Pausar')).toBeDefined();
        expect(button(render('INACTIVE', { view }), 'Activar')).toBeDefined();
      });

      it('emits the offer id on toggle and edit', () => {
        const root = render('ACTIVE', { view });
        const toggled: number[] = [];
        const edited: number[] = [];
        fixture.componentInstance.toggleActive.subscribe(id => toggled.push(id));
        fixture.componentInstance.edit.subscribe(id => edited.push(id));

        button(root, 'Pausar')?.click();
        button(root, 'Editar')?.click();

        expect(toggled).toEqual([7]);
        expect(edited).toEqual([7]);
      });

      it('offers no activation for an expired offer, only editing', () => {
        const root = render('EXPIRED', { view });

        expect(button(root, 'Activar')).toBeUndefined();
        expect(button(root, 'Pausar')).toBeUndefined();
        expect(button(root, 'Editar')).toBeDefined();
        expect(root.textContent).toContain('Vencida');
      });

      it('names every action after its offer, so identical labels stay tellable apart', () => {
        const root = render('ACTIVE', { view });
        const names = Array.from(root.querySelectorAll('button')).map(candidate =>
          candidate.getAttribute('aria-label'),
        );

        expect(names).toEqual(['Pausar Escudo Arcano', 'Editar Escudo Arcano']);
        expect(button(root, 'Pausar')).toBeDefined();

        const paused = render('INACTIVE', { view });
        expect(
          Array.from(paused.querySelectorAll('button')).map(candidate =>
            candidate.getAttribute('aria-label'),
          ),
        ).toEqual(['Activar Escudo Arcano', 'Editar Escudo Arcano']);
      });

      it('disables both actions while a change is in flight', () => {
        const root = render('ACTIVE', { view, busy: true });

        expect(button(root, 'Pausar')?.disabled).toBe(true);
        expect(button(root, 'Editar')?.disabled).toBe(true);
      });

      it('shows no actions at all when read-only', () => {
        const root = render('ACTIVE', { view, readOnly: true });

        expect(root.querySelectorAll('button').length).toBe(0);
        expect(root.textContent).toContain('Escudo Arcano');
      });
    });
  }
});
