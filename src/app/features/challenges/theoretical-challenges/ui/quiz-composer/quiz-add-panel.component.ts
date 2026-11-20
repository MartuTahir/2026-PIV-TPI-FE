import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core';

import {
  GenericButton,
  GenericDisclosure,
  GenericDrawer,
  GenericIcon,
  GenericIconButton,
  GenericTabItem,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../core/i18n';

/** The three ways to add questions in the panel. */
export type AddPanelTab = 'write' | 'bank' | 'ai';

/** One question waiting in «Elegidas» to be added to the challenge. */
export interface PickedLine {
  key: string;
  statement: string;
  origin: AddPanelTab;
}

const ADD_PANEL_TABS: readonly AddPanelTab[] = ['write', 'bank', 'ai'];

/**
 * The «Agregar preguntas» panel of the new challenge wizard (Figma 2.11): Escribir, Banco and IA
 * as tabs, the questions picked so far under «Elegidas», and one «Añadir al desafío» for all of
 * them. Presentational: the page projects each tab and owns what is picked.
 */
@Component({
  selector: 'app-quiz-add-panel',
  imports: [
    GenericButton,
    GenericDisclosure,
    GenericDrawer,
    GenericIcon,
    GenericIconButton,
    GenericTabs,
    OverlayFocusDirective,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './quiz-add-panel.component.css',
  template: `
    <generic-drawer
      side="right"
      size="lg"
      [open]="open()"
      [dismissable]="!adding()"
      [title]="'myQuiz.wizard.panel.title' | t"
      [subtitle]="'myQuiz.wizard.panel.subtitle' | t"
      [closeLabel]="'myQuiz.wizard.panel.close' | t"
      (closed)="closed.emit()"
    >
      <div class="add-panel">
        <generic-tabs
          #strip
          level="secondary"
          [tabs]="tabs()"
          [label]="'myQuiz.wizard.panel.tabsLabel' | t"
          [activeId]="tab()"
          (tabChange)="selectTab($event.id)"
        />
        <generic-disclosure
          class="picked"
          density="compact"
          [title]="'myQuiz.wizard.panel.picked' | t: { count: picked().length }"
          [summary]="'myQuiz.wizard.panel.view' | t"
        >
          @if (picked().length === 0) {
            <p class="none">{{ 'myQuiz.wizard.panel.pickedNone' | t }}</p>
          } @else {
            <ul class="picked-list">
              @for (line of picked(); track line.key) {
                <li class="picked-row">
                  <span class="picked-statement">{{ line.statement }}</span>
                  <span class="picked-origin">
                    {{ 'myQuiz.wizard.panel.origin.' + line.origin | t }}
                  </span>
                  <button
                    genericIconButton
                    type="button"
                    size="sm"
                    [disabled]="adding()"
                    [attr.aria-label]="
                      'myQuiz.wizard.panel.removePicked' | t: { statement: line.statement }
                    "
                    (click)="remove.emit(line.key)"
                  >
                    <generic-icon name="close" [size]="14" />
                  </button>
                </li>
              }
            </ul>
          }
        </generic-disclosure>
        <!-- Hidden, not removed: what is written or ticked in a tab stays while another one is open. -->
        <div
          role="tabpanel"
          [id]="strip.panelId('write')"
          [attr.aria-labelledby]="strip.tabId('write')"
          [hidden]="tab() !== 'write'"
        >
          <ng-content select="[addWrite]" />
        </div>
        <div
          role="tabpanel"
          [id]="strip.panelId('bank')"
          [attr.aria-labelledby]="strip.tabId('bank')"
          [hidden]="tab() !== 'bank'"
        >
          <ng-content select="[addBank]" />
        </div>
        @if (aiAvailable()) {
          <div
            role="tabpanel"
            [id]="strip.panelId('ai')"
            [attr.aria-labelledby]="strip.tabId('ai')"
            [hidden]="tab() !== 'ai'"
          >
            <ng-content select="[addAi]" />
          </div>
        }
      </div>
      <div footer class="add-foot">
        <generic-button variant="quiet" [disabled]="adding()" (click)="closed.emit()">
          {{ 'myQuiz.wizard.panel.cancel' | t }}
        </generic-button>
        <generic-button
          variant="primary"
          [disabled]="picked().length === 0 || adding()"
          (click)="confirm.emit()"
        >
          {{ 'myQuiz.wizard.panel.confirm' | t: { count: picked().length } }}
        </generic-button>
      </div>
    </generic-drawer>
  `,
})
export class QuizAddPanelComponent {
  private readonly i18n = inject(I18nPort);

  readonly open = input(false);
  readonly tab = model<AddPanelTab>('write');
  /** Whether the course lets this challenge ask the AI for questions: without it, no IA tab. */
  readonly aiAvailable = input(false);
  readonly picked = input<readonly PickedLine[]>([]);
  /** The picked questions are being added: nothing else can be done meanwhile. */
  readonly adding = input(false);

  /** The X, Esc, the backdrop or «Cancelar». */
  readonly closed = output<void>();
  /** «Añadir al desafío». */
  readonly confirm = output<void>();
  /** The ✕ of a picked question, by its key. */
  readonly remove = output<string>();

  protected readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'write', label: this.i18n.t('myQuiz.wizard.add.write'), icon: 'edit' },
      { id: 'bank', label: this.i18n.t('myQuiz.wizard.add.bank'), icon: 'book' },
      ...(this.aiAvailable()
        ? [{ id: 'ai', label: this.i18n.t('myQuiz.wizard.add.ai'), icon: 'bot' as const }]
        : []),
    ];
  });

  protected selectTab(id: string): void {
    const tab = ADD_PANEL_TABS.find(candidate => candidate === id);
    if (tab) this.tab.set(tab);
  }
}
