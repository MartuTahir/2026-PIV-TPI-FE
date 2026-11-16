import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericSelect, GenericSelectOption } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

/** A key the person can ask for the models it offers. */
export interface ModelDiscoverySource {
  readonly id: string;
  readonly name: string;
  /** `idle` until the person asks; `done` once the key answered (or failed to). */
  readonly state: 'idle' | 'loading' | 'done';
  /** Models the key offers that are not registered yet; only meaningful when `done`. */
  readonly found: number;
}

/**
 * "Buscar más modelos": the model selectors list the registered models, and the person asks one
 * key at a time for the rest. Asking is a connection test, which some providers bill as an
 * inference, so the screen never does it on its own.
 */
@Component({
  selector: 'app-model-discovery',
  imports: [GenericSelect, TPipe],
  templateUrl: './model-discovery.component.html',
  styleUrl: './model-discovery.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModelDiscoveryComponent {
  private readonly i18n = inject(I18nPort);

  readonly sources = input<readonly ModelDiscoverySource[]>([]);
  /** The key the person asked for its models. */
  readonly requested = output<string>();

  /** The last key asked here: the status line talks about it. */
  readonly picked = signal('');

  readonly options = computed<GenericSelectOption[]>(() =>
    this.sources().map(source => ({
      value: source.id,
      label: source.name,
      disabled: source.state === 'loading',
    })),
  );

  /** What happened with the key asked last; empty before asking. */
  readonly status = computed(() => {
    const source = this.sources().find(item => item.id === this.picked());
    if (!source || source.state === 'idle') {
      return '';
    }
    if (source.state === 'loading') {
      return this.i18n.t('admin.llm.functions.discovery.loading', { name: source.name });
    }
    if (source.found === 0) {
      return this.i18n.t('admin.llm.functions.discovery.none', { name: source.name });
    }
    return this.i18n.t(
      source.found === 1
        ? 'admin.llm.functions.discovery.foundOne'
        : 'admin.llm.functions.discovery.found',
      { name: source.name, count: source.found },
    );
  });

  /** @param value the key chosen in the select; the empty placeholder asks nothing */
  pick(value: string): void {
    this.picked.set(value);
    if (value) {
      this.requested.emit(value);
    }
  }
}
