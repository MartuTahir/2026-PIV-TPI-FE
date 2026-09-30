import { JsonPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCodeBlock,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import {
  ChallengePublishMessageComponent,
  ChallengePublishMessagePayload,
} from '../../ui/challenge-publish-message/challenge-publish-message.component';

type ScenarioId = 'normal' | 'blank' | 'html';

interface Scenario {
  id: ScenarioId;
  label: string;
  title: string;
  dueDate: string;
}

/** Mock title/dueDate pairs fed to the field — no backend call anywhere here. */
const SCENARIOS: Scenario[] = [
  {
    id: 'normal',
    label: 'Normal',
    title: 'Desafío de árboles binarios',
    dueDate: '2026-10-20T23:59:00',
  },
  {
    id: 'blank',
    label: 'Mensaje en blanco',
    title: 'Desafío de grafos',
    dueDate: '2026-11-05T23:59:00',
  },
  {
    id: 'html',
    label: 'Pegado de HTML',
    title: 'Desafío de programación dinámica',
    dueDate: '2026-11-12T23:59:00',
  },
];

/** Copy-pasteable sample: bold markup plus a script tag that must never execute. */
const HTML_PASTE_SAMPLE =
  '<b>Importante</b>: no te olvides de entregar a tiempo. <script>alert("hackeado")</script>';

/**
 * Dev/demo-only "vista simulada" for HU2/5 (#1129-#1131): exercises
 * `ChallengePublishMessageComponent` with three mock scenarios so the
 * counter, live preview and HTML sanitization are visible without a
 * backend call or the (still unbuilt) "Publicar" trigger.
 */
@Component({
  selector: 'app-challenge-publish-preview-page',
  imports: [
    ChallengePublishMessageComponent,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCodeBlock,
    GenericSubtitle,
    GenericTitle,
    JsonPipe,
  ],
  template: `
    <section class="preview-page">
      <header>
        <generic-title [level]="2">Vista simulada: mensaje personalizado</generic-title>
        <generic-subtitle>
          Demo sin backend (HU2/5): contador, vista previa y sanitización de HTML pegado.
        </generic-subtitle>
      </header>

      <div class="scenario-selector">
        @for (scenario of scenarios; track scenario.id) {
          <generic-button
            type="button"
            [variant]="scenario.id === activeScenarioId() ? 'cyan' : 'ghost'"
            size="sm"
            (click)="selectScenario(scenario.id)"
          >
            {{ scenario.label }}
          </generic-button>
        }
      </div>

      @switch (activeScenarioId()) {
        @case ('normal') {
          <app-challenge-publish-message
            [title]="activeScenario().title"
            [dueDate]="activeScenario().dueDate"
            (confirmed)="onConfirmed($event)"
          />
        }
        @case ('blank') {
          <app-challenge-publish-message
            [title]="activeScenario().title"
            [dueDate]="activeScenario().dueDate"
            (confirmed)="onConfirmed($event)"
          />
        }
        @case ('html') {
          <generic-card tone="default" padding="md">
            <p>Copiá y pegá este texto en el campo de mensaje para ver cómo se sanitiza:</p>
            <generic-code-block [code]="htmlPasteSample" language="html" />
          </generic-card>
          <app-challenge-publish-message
            [title]="activeScenario().title"
            [dueDate]="activeScenario().dueDate"
            (confirmed)="onConfirmed($event)"
          />
        }
      }

      @if (lastConfirmed(); as confirmed) {
        <generic-callout tone="green" title="Mensaje confirmado">
          <pre>{{ confirmed | json }}</pre>
        </generic-callout>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
      }

      .preview-page {
        display: grid;
        gap: 1.25rem;
      }

      .scenario-selector {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
      }

      pre {
        white-space: pre-wrap;
        word-break: break-word;
        color: var(--tpi-text, inherit);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengePublishPreviewPageComponent {
  readonly scenarios = SCENARIOS;
  readonly htmlPasteSample = HTML_PASTE_SAMPLE;

  readonly activeScenarioId = signal<ScenarioId>('normal');
  readonly lastConfirmed = signal<ChallengePublishMessagePayload | undefined>(undefined);

  readonly activeScenario = computed(
    () =>
      this.scenarios.find(scenario => scenario.id === this.activeScenarioId()) ?? this.scenarios[0],
  );

  selectScenario(id: ScenarioId): void {
    this.activeScenarioId.set(id);
    this.lastConfirmed.set(undefined);
  }

  onConfirmed(payload: ChallengePublishMessagePayload): void {
    this.lastConfirmed.set(payload);
  }
}
