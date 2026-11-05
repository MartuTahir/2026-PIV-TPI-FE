import { HttpResourceRef } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericDisclosure,
  GenericEmptyState,
  GenericInput,
  GenericSegmented,
  GenericSpinner,
  GenericText,
  GenericTimeField,
} from '@2026-p4-fe/ui';

import { SystemSettingsService } from '../../../../../../core/config/system-settings';
import { RegionalFormatService } from '../../../../../../core/format';
import { HttpGenericService, skipErrorToast } from '../../../../../../core/http';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { ErrorStateComponent } from '../../../../../../core/ui/error-state/error-state.component';
import { TokenStoreService } from '../../../../../../core/services/token-store.service';

import {
  EvidenceTelemetry,
  EvidenceTelemetryRange,
} from '../../data-access/evidence-telemetry.models';
import { EvidenceDrilldown } from '../../data-access/evidence-drilldown';
import { evidenceDistribution } from '../../data-access/evidence-dashboard';
import {
  evidenceReviewSignalTone,
  evidenceSignalSections,
} from '../../data-access/evidence-review-signals';
import {
  EVIDENCE_TELEMETRY_CONFIG,
  EVIDENCE_UUID,
  evidenceTelemetryBucketSeconds,
  evidenceTelemetryParams,
  isEvidenceTelemetryRange,
} from '../../data-access/evidence-telemetry-query';
import { EvidenceSummary, TimelineItem } from '../../evidence-panel.models';
import { EvidenceLinkedEventsComponent } from '../../ui/evidence-linked-events/evidence-linked-events.component';
import { evidenceSummaryEndpoint } from '../../evidence-panel.service';
import { evidenceErrorStatus } from '../../evidence-panel.state';
import { EvidenceTelemetryChartsComponent } from '../../ui/evidence-telemetry-charts/evidence-telemetry-charts.component';

/** Native rendering shares the ordinary evidence authorization boundary; no iframe or trust bypass. */
@Component({
  selector: 'app-evidence-telemetry',
  imports: [
    NgTemplateOutlet,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericDisclosure,
    GenericEmptyState,
    GenericInput,
    GenericSegmented,
    GenericSpinner,
    GenericText,
    GenericTimeField,
    TPipe,
    ErrorStateComponent,
    EvidenceTelemetryChartsComponent,
    EvidenceLinkedEventsComponent,
  ],
  templateUrl: './evidence-telemetry.component.html',
  styleUrl: './evidence-telemetry.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EvidenceTelemetryComponent {
  readonly config = inject(EVIDENCE_TELEMETRY_CONFIG);
  private readonly systemSettings = inject(SystemSettingsService);
  private readonly regionalFormat = inject(RegionalFormatService);
  private readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);
  private readonly http = this.config.enabled ? inject(HttpGenericService) : null;
  private readonly session = this.config.enabled ? inject(TokenStoreService) : null;
  readonly attemptId = input.required<string>();
  readonly showReviewSignals = input(true);
  /** The period presets and the custom range; off where the chart always covers the attempt. */
  readonly showRangeControls = input(true);
  readonly eventMetadata = input<readonly TimelineItem[]>([]);
  readonly fromTs = input.required<string>();
  readonly toTs = input.required<string>();
  readonly referenceSelected = output<string>();
  readonly recordsSelected = output<EvidenceDrilldown>();
  readonly selectedRange = input<EvidenceTelemetryRange | null>(null);
  readonly rangeChanged = output<EvidenceTelemetryRange>();
  readonly recordedTypesChanged = output<readonly string[] | null>();
  private readonly range = computed(
    () => this.selectedRange() ?? { fromTs: this.fromTs(), toTs: this.toTs() },
  );
  readonly draftFrom = linkedSignal(() => this.range().fromTs);
  readonly draftTo = linkedSignal(() => this.range().toTs);
  readonly calendarFrom = computed(() =>
    this.draftFrom() ? this.localCalendarValue(new Date(this.draftFrom())) : '',
  );
  readonly calendarTo = computed(() =>
    this.draftTo() ? this.localCalendarValue(new Date(this.draftTo())) : '',
  );
  readonly calendarDraft = linkedSignal(() => ({
    from: this.timeParts(this.range().fromTs),
    to: this.timeParts(this.range().toTs),
  }));
  readonly rangeOptions = computed(() => [
    { value: 'all', label: this.i18n.t('evidencePanel.charts.entireAttempt') },
    { value: '30', label: this.i18n.t('evidencePanel.charts.lastThirty') },
    { value: '60', label: this.i18n.t('evidencePanel.charts.lastHour') },
    { value: 'custom', label: this.i18n.t('evidencePanel.charts.customRange') },
  ]);
  readonly activeRangePreset = computed(() => {
    const range = this.range();
    const end = Date.parse(this.toTs());
    const start = Date.parse(this.fromTs());
    if (Date.parse(range.toTs) !== end) return 'custom';
    if (Date.parse(range.fromTs) === start) return 'all';
    for (const minutes of [30, 60]) {
      if (Date.parse(range.fromTs) === Math.max(start, end - minutes * 60_000))
        return String(minutes);
    }
    return 'custom';
  });
  readonly selectedRangePreset = linkedSignal(() => this.activeRangePreset());
  readonly rangeError = signal(false);
  readonly rangeOpen = signal(false);
  private readonly rangeForm = viewChild<ElementRef<HTMLElement>>('rangeForm');
  private readonly check = signal(0);
  private readonly actor = computed(() =>
    this.session?.isAuthenticated() ? this.session.userId() : null,
  );
  private readonly context = computed(() =>
    JSON.stringify([
      this.actor(),
      this.session?.claims(),
      this.attemptId(),
      this.range(),
      this.i18n.lang(),
      this.check(),
    ]),
  );
  private readonly summaryContext = signal<string | null>(null);
  /** Only an attempt with an ACTIVE session is polled; closed attempts keep manual refresh. */
  private readonly attemptIsActive = computed(() => {
    const summary = this.summary();
    if (summary?.status() !== 'resolved') return false;
    return Boolean(summary.value()?.sessions?.some(session => session.state === 'ACTIVE'));
  });
  private readonly telemetryContext = signal<string | null>(null);
  private readonly summary = signal<HttpResourceRef<EvidenceSummary | undefined> | null>(null);
  private readonly telemetry = signal<HttpResourceRef<EvidenceTelemetry | undefined> | null>(null);
  readonly telemetryValue = computed(() =>
    this.telemetryContext() === this.context() && this.telemetry()?.hasValue()
      ? this.telemetry()?.value()
      : undefined,
  );
  /** Summary flags cover the entire attempt, independently of the chart time range. */
  readonly reviewSignals = computed(() => {
    const summary = this.summary();
    return this.summaryContext() === this.context() &&
      summary?.status() === 'resolved' &&
      summary.value()?.attemptId === this.attemptId()
      ? evidenceSignalSections(summary.value()?.flags ?? []).review
      : null;
  });
  readonly reviewSignalTone = computed(() =>
    evidenceReviewSignalTone(this.reviewSignals()?.count ?? 0),
  );
  readonly rangeLabel = computed(() => {
    const range = this.range();
    if (!isEvidenceTelemetryRange(range.fromTs, range.toTs)) {
      return this.i18n.t('evidencePanel.telemetry.unknownTime');
    }
    return `${this.regionalFormat.dateTime(range.fromTs)} – ${this.regionalFormat.dateTime(range.toTs)}`;
  });
  readonly localTimeZone = computed(() => this.systemSettings.settings().timeZone);
  readonly state = computed(() => {
    if (!this.config.enabled) return 'disabled';
    if (!this.actor()) return 'denied';
    if (
      !EVIDENCE_UUID.test(this.attemptId()) ||
      !isEvidenceTelemetryRange(this.range().fromTs, this.range().toTs)
    )
      return 'error';
    if (this.summaryContext() !== this.context()) return 'loading';
    const summary = this.summary();
    if (summary?.status() === 'error') return this.errorState(summary.error());
    if (summary?.status() !== 'resolved') return 'loading';
    const value = summary.value();
    if (value?.attemptId !== this.attemptId() || !Array.isArray(value.sessions)) return 'error';
    if (!value.sessions.length) return 'empty';
    if (this.telemetryContext() !== this.context()) return 'loading';
    const telemetry = this.telemetry();
    if (telemetry?.status() === 'error') return this.errorState(telemetry.error());
    if (!telemetry?.hasValue()) return 'loading';
    const data = this.telemetryValue();
    if (
      data?.projectionVersion !== '1' ||
      data.groupCatalogVersion !== '1' ||
      !['series', 'buckets', 'spans', 'markers', 'clockEpisodes', 'freshness', 'lanes'].every(key =>
        Array.isArray(data[key as keyof EvidenceTelemetry]),
      ) ||
      !Number.isFinite(data.bucketSeconds) ||
      data.bucketSeconds <= 0
    )
      return 'error';
    return 'ready';
  });

  constructor() {
    effect(() => {
      const data = this.telemetryValue();
      this.recordedTypesChanged.emit(
        data ? evidenceDistribution(data).map(item => item.eventType) : null,
      );
    });
    // Own each resource's lifetime: dropping a request alone does not abort it in Angular 22.
    effect(onCleanup => {
      const context = this.context();
      const id = this.attemptId();
      if (
        !this.http ||
        !this.actor() ||
        !EVIDENCE_UUID.test(id) ||
        !isEvidenceTelemetryRange(this.range().fromTs, this.range().toTs)
      ) {
        this.summary.set(null);
        return;
      }
      const http = this.http;
      const resource = untracked(() =>
        // Both reads are quiet: the charts show their own "could not load" state, and the 30 s
        // refresh must not toast every time a failing backend answers.
        http.resource<EvidenceSummary>(
          () => ({ url: evidenceSummaryEndpoint(id), context: skipErrorToast() }),
          { injector: this.injector },
        ),
      );
      this.summary.set(resource);
      this.summaryContext.set(context);
      onCleanup(() => resource.destroy());
    });
    effect(onCleanup => {
      const context = this.context();
      const summary = this.summary();
      const id = this.attemptId();
      const range = this.range();
      if (
        !this.http ||
        !this.actor() ||
        this.summaryContext() !== context ||
        summary?.status() !== 'resolved'
      ) {
        this.telemetry.set(null);
        return;
      }
      const value = summary.value();
      if (value?.attemptId !== id || !Array.isArray(value.sessions) || !value.sessions.length) {
        this.telemetry.set(null);
        return;
      }
      const http = this.http;
      const resource = untracked(() =>
        http.resource<EvidenceTelemetry>(
          () => ({
            url: evidenceSummaryEndpoint(id).replace(/summary$/, 'telemetry'),
            params: evidenceTelemetryParams({
              ...range,
              bucketSeconds: evidenceTelemetryBucketSeconds(range.fromTs, range.toTs),
            }),
            context: skipErrorToast(),
          }),
          { injector: this.injector },
        ),
      );
      this.telemetry.set(resource);
      this.telemetryContext.set(context);
      onCleanup(() => resource.destroy());
    });
    if (this.config.enabled) {
      const timer = setInterval(() => {
        if (
          this.actor() &&
          document.visibilityState === 'visible' &&
          this.attemptIsActive() &&
          !this.telemetry()?.isLoading() &&
          this.state() !== 'denied'
        ) {
          if (this.state() === 'ready') this.telemetry()?.reload();
          else if (this.state() === 'error' || this.state() === 'empty') this.reauthorize();
        }
      }, 30_000);
      inject(DestroyRef).onDestroy(() => clearInterval(timer));
    }
  }

  reauthorize(): void {
    this.check.update(value => value + 1);
  }

  applyRange(): void {
    const range = { fromTs: this.draftFrom(), toTs: this.draftTo() };
    if (!isEvidenceTelemetryRange(range.fromTs, range.toTs)) {
      this.rangeError.set(true);
      this.rangeOpen.set(true);
      requestAnimationFrame(() => {
        const form = this.rangeForm()?.nativeElement;
        (
          form?.querySelector<HTMLInputElement>('input:invalid') ??
          form?.querySelector<HTMLInputElement>('input')
        )?.focus();
      });
      return;
    }
    this.rangeError.set(false);
    this.rangeChanged.emit(range);
  }

  setCalendar(boundary: 'from' | 'to', value: string): void {
    const parsed = new Date(value);
    // Read local wall time, reject impossible dates/DST gaps, then send an unambiguous UTC instant.
    const timestamp =
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) &&
      Number.isFinite(parsed.getTime()) &&
      this.localCalendarValue(parsed) === value
        ? parsed.toISOString()
        : '';
    (boundary === 'from' ? this.draftFrom : this.draftTo).set(timestamp);
    this.rangeError.set(false);
  }

  private timeParts(timestamp: string): { date: string; time: string } {
    const parsed = new Date(timestamp);
    if (!Number.isFinite(parsed.getTime())) return { date: '', time: '' };
    const local = this.localCalendarValue(parsed);
    return {
      date: local.slice(0, 10),
      time: local.slice(11, 16),
    };
  }

  private localCalendarValue(date: Date): string {
    const pad = (value: number): string => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  calendarError(boundary: 'from' | 'to', part: 'date' | 'time'): string {
    if (!this.rangeError()) return '';
    const value = this.calendarDraft()[boundary][part];
    const valid =
      part === 'date'
        ? /^\d{4}-\d{2}-\d{2}$/.test(value) &&
          Number.isFinite(Date.parse(`${value}T00:00:00Z`)) &&
          new Date(`${value}T00:00:00Z`).toISOString().startsWith(value)
        : /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
    return valid
      ? ''
      : this.i18n.t(`evidencePanel.charts.${part === 'date' ? 'rangeError' : 'timeHint'}`);
  }

  setCalendarPart(boundary: 'from' | 'to', part: 'date' | 'time', value: string): void {
    this.calendarDraft.update(draft => ({
      ...draft,
      [boundary]: { ...draft[boundary], [part]: value },
    }));
    const draft = this.calendarDraft()[boundary];
    const valid =
      /^\d{4}-\d{2}-\d{2}$/.test(draft.date) && /^([01]\d|2[0-3]):[0-5]\d$/.test(draft.time);
    this.setCalendar(boundary, valid ? `${draft.date}T${draft.time}` : '');
  }

  onRangePreset(id: string): void {
    this.selectedRangePreset.set(id);
    if (id === 'custom') {
      this.rangeOpen.set(true);
      return;
    }
    this.rangeOpen.set(false);
    this.selectRange(id === 'all' ? null : Number(id));
  }

  selectRange(minutes: number | null): void {
    const end = Date.parse(this.toTs());
    const start = Date.parse(this.fromTs());
    if (!Number.isFinite(start) || !Number.isFinite(end)) return;
    this.draftFrom.set(
      new Date(minutes === null ? start : Math.max(start, end - minutes * 60000)).toISOString(),
    );
    this.draftTo.set(new Date(end).toISOString());
    this.applyRange();
  }

  private errorState(error: unknown): 'denied' | 'error' {
    return [401, 403].includes(evidenceErrorStatus(error) ?? 0) ? 'denied' : 'error';
  }
}
