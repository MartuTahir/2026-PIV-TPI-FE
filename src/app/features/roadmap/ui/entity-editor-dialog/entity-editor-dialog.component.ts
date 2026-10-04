import { Component, input, output, signal } from '@angular/core';

import { GenericButton, GenericCheckbox, GenericInput, GenericModal } from '@2026-p4-fe/ui';

import type { Biome, AttachmentType } from '../../domain/world-gen/world-types';
import type { LivesPolicy, NodeType } from '../../data-access/roadmap/roadmap.models';
import { ATTACHMENT_TYPE_LABEL, LIVES_POLICY_LABEL, NODE_TYPE_LABEL } from '../labels';

export type EditorKind = 'section' | 'module' | 'attachment' | 'node';

export interface EditorResult {
  title: string;
  description: string;
  color?: string;
  biome?: Biome;
  type?: AttachmentType;
  url?: string;
  nodeType?: NodeType;
  challengeId?: string;
  isMandatory?: boolean;
  // Lives policy for challenge nodes (T-41.3). Absent means keep the current one.
  livesPolicy?: LivesPolicy;
  // Visible but not startable when false (T-41.3). Absent means keep the current one.
  available?: boolean;
}

@Component({
  selector: 'app-entity-editor-dialog',
  standalone: true,
  imports: [GenericButton, GenericCheckbox, GenericInput, GenericModal],
  template: `
    <generic-modal
      [open]="true"
      size="md"
      tone="cyan"
      [title]="heading()"
      (closed)="cancelled.emit()"
    >
      <label class="field">
        Título
        <input
          [value]="title()"
          (input)="title.set(inputValue($event))"
          placeholder="Nombre o título..."
          class="field-input"
        />
      </label>

      <label class="field">
        Descripción
        <textarea
          [value]="description()"
          (input)="description.set(inputValue($event))"
          rows="2"
          placeholder="Descripción u objetivos..."
          class="field-input"
        ></textarea>
      </label>

      @if (kind() === 'section') {
        <div class="field-grid">
          <label class="field">
            Color
            <div class="color-row">
              <input
                type="color"
                [value]="color()"
                (input)="color.set(inputValue($event))"
                class="color-input"
              />
              <span class="color-value">{{ color() }}</span>
            </div>
          </label>

          <label class="field">
            Bioma (Mundo 3D)
            <select [value]="biome()" (change)="biome.set(inputBiome($event))" class="field-input">
              <option value="meadow">🌿 Pradera</option>
              <option value="desert">🏜️ Desierto</option>
              <option value="snow">❄️ Nieve</option>
              <option value="lava">🌋 Lava</option>
            </select>
          </label>
        </div>
      }

      @if (kind() === 'attachment') {
        <div class="field-grid">
          <label class="field">
            Tipo
            <select [value]="type()" (change)="type.set(inputType($event))" class="field-input">
              @for (t of types; track t) {
                <option [value]="t">{{ iconOf(t) }} {{ typeLabel[t] }}</option>
              }
            </select>
          </label>
          <label class="field">
            URL del recurso
            <input
              [value]="url()"
              (input)="url.set(inputValue($event))"
              placeholder="https://…"
              class="field-input"
            />
          </label>
        </div>
      }

      @if (kind() === 'node') {
        <div class="field-grid">
          <label class="field">
            Tipo de nodo
            <select
              [value]="nodeType()"
              (change)="nodeType.set(inputNodeType($event))"
              class="field-input"
            >
              @for (t of nodeTypes; track t) {
                <option [value]="t">{{ nodeTypeLabel[t] }}</option>
              }
            </select>
          </label>
          @if (nodeType() === 'theory') {
            <label class="field">
              URL del recurso
              <input
                [value]="url()"
                (input)="url.set(inputValue($event))"
                placeholder="https://…"
                class="field-input"
              />
            </label>
            <generic-checkbox
              label="Lectura obligatoria"
              [checked]="isMandatory()"
              (checkedChange)="isMandatory.set($event)"
            />
          }
          @if (isChallengeType()) {
            <generic-input
              label="ID del desafío (Motor)"
              placeholder="uuid del desafío…"
              [value]="challengeId()"
              (valueChange)="challengeId.set($event)"
            />
          }
          @if (isPolicyType()) {
            <label class="field">
              Política de vidas
              <select
                [value]="livesPolicy()"
                (change)="livesPolicy.set(inputLivesPolicy($event))"
                class="field-input"
              >
                @for (p of livesPolicies; track p) {
                  <option [value]="p">{{ livesPolicyLabel[p] }}</option>
                }
              </select>
            </label>
          }
          @if (!isNew()) {
            <generic-checkbox
              label="Disponible"
              [checked]="available()"
              (checkedChange)="available.set($event)"
            />
          }
          @if (retriesFromMotor() !== null) {
            <p class="field-hint">Reintentos (Motor): {{ retriesFromMotor() }} · solo lectura</p>
          }
        </div>
      }

      <div footer class="dialog-actions">
        <generic-button variant="ghost" size="sm" (click)="cancelled.emit()">
          Cancelar
        </generic-button>
        <generic-button size="sm" [disabled]="!title().trim()" (click)="save()">
          Guardar
        </generic-button>
      </div>
    </generic-modal>
  `,
  styles: `
    .field {
      display: block;
      margin-top: 0.75rem;
      font-size: 0.75rem;
      font-weight: 600;
    }
    .field-input {
      display: block;
      width: 100%;
      margin-top: 0.25rem;
      padding: 0.375rem 0.625rem;
      border-radius: 0.25rem;
      font: inherit;
      font-size: 0.875rem;
      font-weight: 400;
    }
    .field-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 0.75rem;
    }
    .field-hint {
      margin: 0.25rem 0 0;
      font-size: 0.75rem;
      font-weight: 400;
      opacity: 0.7;
    }
    .color-row {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-top: 0.25rem;
    }
    .color-input {
      width: 3rem;
      height: 2rem;
      padding: 0;
      border: 1px solid var(--border-subtle);
      border-radius: 0.25rem;
      background: transparent;
      cursor: pointer;
    }
    .color-value {
      font:
        0.75rem ui-monospace,
        monospace;
      opacity: 0.7;
    }
    .dialog-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.5rem;
      padding: 0.75rem 1.25rem;
      border-top: 1px solid var(--border-subtle);
    }
    @media (min-width: 640px) {
      .field-grid {
        grid-template-columns: 1fr 1fr;
      }
    }
  `,
})
export class EntityEditorDialogComponent {
  readonly kind = input<EditorKind>('section');
  readonly heading = input('Editar');
  readonly initialTitle = input('');
  readonly initialDescription = input('');
  readonly initialColor = input('#6366f1');
  readonly initialBiome = input<Biome>('meadow');
  readonly initialType = input<AttachmentType>('document');
  readonly initialUrl = input('');
  readonly initialNodeType = input<NodeType>('theory');
  readonly initialChallengeId = input('');
  readonly initialIsMandatory = input(true);
  readonly initialLivesPolicy = input<LivesPolicy>('STANDARD');
  readonly initialAvailable = input(true);
  /** Retries reported by the Motor (P-23): shown read-only, never edited here. */
  readonly retriesFromMotor = input<number | null>(null);
  /** New nodes are always created available (backend default); the flag is edited afterwards. */
  readonly isNew = input(false);

  saveResult = output<EditorResult>();
  cancelled = output<void>();

  readonly title = signal('');
  readonly description = signal('');
  readonly color = signal('#6366f1');
  readonly biome = signal<Biome>('meadow');
  readonly type = signal<AttachmentType>('document');
  readonly url = signal('');
  readonly nodeType = signal<NodeType>('theory');
  readonly challengeId = signal('');
  readonly isMandatory = signal(true);
  readonly livesPolicy = signal<LivesPolicy>('STANDARD');
  readonly available = signal(true);
  typeLabel = ATTACHMENT_TYPE_LABEL;
  types: AttachmentType[] = ['document', 'video', 'link', 'image', 'exercise'];
  nodeTypeLabel = NODE_TYPE_LABEL;
  nodeTypes: NodeType[] = ['theory', 'theoretical-challenge', 'practical-challenge', 'boss'];
  livesPolicyLabel = LIVES_POLICY_LABEL;
  livesPolicies: LivesPolicy[] = ['STANDARD', 'RECOVERY', 'LLM'];

  constructor() {
    queueMicrotask(() => {
      this.title.set(this.initialTitle());
      this.description.set(this.initialDescription());
      this.color.set(this.initialColor());
      this.biome.set(this.initialBiome());
      this.type.set(this.initialType());
      this.url.set(this.initialUrl());
      this.nodeType.set(this.initialNodeType());
      this.challengeId.set(this.initialChallengeId());
      this.isMandatory.set(this.initialIsMandatory());
      this.livesPolicy.set(this.initialLivesPolicy());
      this.available.set(this.initialAvailable());
    });
  }

  /** Theoretical/practical challenges need a challengeId; the backend validates it (Motor). */
  isChallengeType(): boolean {
    return this.nodeType() === 'theoretical-challenge' || this.nodeType() === 'practical-challenge';
  }

  /** Only theoretical/practical challenges accept a non-STANDARD lives policy (backend rule). */
  isPolicyType(): boolean {
    return this.isChallengeType();
  }

  inputValue(e: Event): string {
    return (
      (e.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null)?.value ?? ''
    );
  }

  inputType(e: Event): AttachmentType {
    const val = (e.target as HTMLSelectElement | null)?.value;
    return (this.types.includes(val as AttachmentType) ? val : 'document') as AttachmentType;
  }
  inputBiome(e: Event): Biome {
    const val = (e.target as HTMLSelectElement | null)?.value;
    if (val === 'desert') return 'desert';
    if (val === 'snow') return 'snow';
    if (val === 'lava') return 'lava';
    return 'meadow';
  }

  inputNodeType(e: Event): NodeType {
    const val = (e.target as HTMLSelectElement | null)?.value;
    return (this.nodeTypes.includes(val as NodeType) ? val : 'theory') as NodeType;
  }

  inputLivesPolicy(e: Event): LivesPolicy {
    const val = (e.target as HTMLSelectElement | null)?.value;
    return (this.livesPolicies.includes(val as LivesPolicy) ? val : 'STANDARD') as LivesPolicy;
  }

  iconOf(t: AttachmentType): string {
    switch (t) {
      case 'document':
        return '📄';
      case 'video':
        return '🎬';
      case 'link':
        return '🔗';
      case 'image':
        return '🖼️';
      case 'exercise':
        return '✏️';
      default:
        return '📦';
    }
  }

  save(): void {
    this.saveResult.emit({
      title: this.title().trim(),
      description: this.description(),
      color: this.color(),
      biome: this.biome(),
      type: this.type(),
      url: this.url(),
      nodeType: this.nodeType(),
      challengeId: this.challengeId(),
      isMandatory: this.isMandatory(),
      livesPolicy: this.livesPolicy(),
      available: this.available(),
    });
  }
}
