import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { GenericButton, GenericButtonStyle, GenericCallout, GenericModal } from '@2026-p4-fe/ui';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { CHEST_GAME } from '../../data-access/chest-game/chest-game.port';
import { CHEST_SYMBOLS, type ChestCard, type ChestScope } from '../../domain/chest-game';
import { ChestRevealComponent } from './chest-reveal.component';

type Phase =
  | 'loading'
  | 'preview'
  | 'hiding'
  | 'gathering'
  | 'shuffling'
  | 'dealing'
  | 'playing'
  | 'revealing'
  | 'won'
  | 'lost'
  | 'error';
@Component({
  selector: 'app-chest-game',
  imports: [
    TPipe,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericModal,
    OverlayFocusDirective,
    ChestRevealComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './chest-game.component.html',
  styleUrl: './chest-game.component.css',
})
export class ChestGameComponent implements OnInit {
  readonly scope = input.required<ChestScope>();
  readonly closed = output<void>();
  readonly won = output<void>();
  protected readonly phase = signal<Phase>('loading');
  protected readonly open = signal(true);
  protected readonly cards = signal<readonly ChestCard[]>([]);
  protected readonly selected = signal<readonly number[]>([]);
  protected readonly sessionCoins = signal(0);
  protected readonly pending = signal(false);
  protected readonly statusKey = signal('chestGame.loading');
  private readonly game = inject(CHEST_GAME);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);
  private readonly symbols = new Map<string, (typeof CHEST_SYMBOLS)[number]>(
    CHEST_SYMBOLS.map(s => [s.id, s]),
  );
  private attemptId: string | null = null;
  private attemptScope: ChestScope | null = null;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private readonly reducedMotion = !!window.matchMedia?.('(prefers-reduced-motion: reduce)')
    .matches;
  constructor() {
    this.destroyRef.onDestroy(() => {
      for (const timer of this.timers) clearTimeout(timer);
      if (this.attemptId && this.attemptScope) this.game.close(this.attemptScope, this.attemptId);
    });
  }
  ngOnInit(): void {
    void this.initialize();
  }
  private async initialize(): Promise<void> {
    try {
      const scope = { ...this.scope() };
      const attempt = await this.game.open(scope);
      if (this.destroyRef.destroyed) {
        this.game.close(scope, attempt.id);
        return;
      }
      this.attemptScope = scope;
      this.attemptId = attempt.id;
      this.cards.set(attempt.cards);
      this.sessionCoins.set(attempt.sessionCoins);
      this.setPhase('preview');
    } catch {
      if (!this.destroyRef.destroyed) this.setPhase('error');
    }
  }
  protected async begin(): Promise<void> {
    if (this.phase() !== 'preview' || !this.attemptId || !this.attemptScope) return;
    try {
      this.setPhase('hiding');
      await this.wait(360);
      if (!this.alive()) return;
      this.setPhase('gathering');
      await this.wait(450);
      if (!this.alive()) return;
      this.setPhase('shuffling');
      const cards = await this.game.begin(this.attemptScope, this.attemptId);
      await this.wait(750);
      if (!this.alive()) return;
      this.cards.set(cards);
      this.setPhase('dealing');
      await this.wait(650);
      if (this.alive()) this.setPhase('playing');
    } catch {
      if (this.alive()) this.setPhase('error');
    }
  }
  protected async choose(index: number): Promise<void> {
    if (
      this.phase() !== 'playing' ||
      this.pending() ||
      this.selected().includes(index) ||
      !this.attemptId ||
      !this.attemptScope
    )
      return;
    this.pending.set(true);
    try {
      const result = await this.game.pick(this.attemptScope, this.attemptId, index);
      if (!this.alive()) return;
      this.selected.update(selected => [...selected, index]);
      if (result.state === 'first') {
        this.statusKey.set('chestGame.chooseSecond');
        return;
      }
      this.setPhase('revealing');
      await this.wait(650);
      if (!this.alive()) return;
      this.sessionCoins.set(result.sessionCoins);
      this.setPhase(result.state);
      if (result.state === 'won') this.won.emit();
    } catch {
      if (this.alive()) this.setPhase('error');
    } finally {
      if (this.alive()) this.pending.set(false);
    }
  }
  protected showFace(index: number): boolean {
    return this.phase() === 'preview' || this.selected().includes(index);
  }
  protected cardImage(card: ChestCard): string {
    return this.symbols.get(card.symbol)?.image ?? '';
  }
  protected cardName(card: ChestCard): string {
    return this.symbols.get(card.symbol)?.name ?? '';
  }
  protected cardLabel(card: ChestCard, index: number): string {
    return this.i18n.t(this.showFace(index) ? 'chestGame.cardFace' : 'chestGame.cardBack', {
      number: index + 1,
      name: this.cardName(card),
    });
  }
  protected finish(): void {
    this.open.set(false);
    this.closed.emit();
  }
  protected onOpenChange(open: boolean): void {
    if (!open) this.finish();
  }
  private setPhase(phase: Phase): void {
    this.phase.set(phase);
    this.statusKey.set('chestGame.' + phase);
  }
  private alive(): boolean {
    return !this.destroyRef.destroyed && this.open();
  }
  private wait(ms: number): Promise<void> {
    return new Promise(resolve => {
      const timer = setTimeout(
        () => {
          this.timers.delete(timer);
          resolve();
        },
        this.reducedMotion ? 0 : ms,
      );
      this.timers.add(timer);
    });
  }
}
