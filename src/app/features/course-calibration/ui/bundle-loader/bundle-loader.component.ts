import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import { GenericButton, GenericCallout, GenericCard, GenericImportButton } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ExportService } from '../../../../core/services/export.service';
import { ToastService } from '../../../../core/services/toast.service';
import { describeIssuePlace } from '../../data-access/bundle-issue-place';
import { failureAnswer } from '../../data-access/calibration.models';
import { CourseCalibrationBundleService } from '../../data-access/calibration-bundle-api';
import { BundleIssue, bundleIssuesOf } from '../../data-access/calibration-bundle.models';
import { IdempotencyKeys } from '../../data-access/course-calibration-api';

/** An error or a warning of the file, with where it is in words and the path the agent knows. */
interface IssueRow {
  place: string;
  path: string;
  message: string;
}

/** What went wrong with a request, to say it in words next to the button that retries it. */
type Problem = 'read' | 'notJson' | 'check' | 'create' | 'conflict' | 'forbidden' | null;

/**
 * Hub of the course calibration: the teacher downloads the package for their AI agent, loads the
 * file the agent built, sees what is wrong with it in plain words (nothing is saved while it is
 * checked) and, when it is valid, creates the draft and goes to review it. A failed request is told
 * here, in a banner, once; creating a draft twice is never possible (one key per attempt).
 */
@Component({
  selector: 'app-bundle-loader',
  imports: [GenericButton, GenericCallout, GenericCard, GenericImportButton, TPipe],
  templateUrl: './bundle-loader.component.html',
  styleUrl: './bundle-loader.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BundleLoaderComponent {
  private readonly api = inject(CourseCalibrationBundleService);
  private readonly exporter = inject(ExportService);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  /** One key per attempt to create: a retry after a lost answer replays the same draft. */
  private readonly keys = new IdempotencyKeys();

  readonly courseId = input.required<string>();
  /** Whoever cannot write cannot create drafts: the loader is then only informative. */
  readonly canWrite = input(true);

  readonly fileName = signal('');
  readonly downloading = signal(false);
  readonly downloadFailed = signal(false);
  readonly checking = signal(false);
  readonly creating = signal(false);
  readonly problem = signal<Problem>(null);
  /** The file as the agent wrote it: sent untouched to create. */
  private readonly bundleText = signal('');
  private readonly bundle = signal<unknown>(null);
  readonly errors = signal<BundleIssue[]>([]);
  readonly warnings = signal<BundleIssue[]>([]);
  /** The file passed the check and can become a draft. */
  readonly valid = signal(false);

  readonly errorRows = computed(() => this.rows(this.errors()));
  readonly warningRows = computed(() => this.rows(this.warnings()));
  readonly hasFile = computed(() => this.fileName() !== '');

  /** Downloads the zip the teacher gives to their AI agent. */
  download(): void {
    if (this.downloading()) return;
    this.downloading.set(true);
    this.downloadFailed.set(false);
    this.api
      .downloadPackage(this.courseId())
      .pipe(
        finalize(() => this.downloading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: blob => this.exporter.saveBlob(blob, 'calibration-package.zip'),
        error: () => this.downloadFailed.set(true),
      });
  }

  /** @param files what the picker gave: the first file is read and checked at once */
  pick(files: File[]): void {
    const file = files[0];
    if (!file) return;
    this.reset();
    this.fileName.set(file.name);
    file
      .text()
      .then(text => this.load(text))
      .catch(() => this.problem.set('read'));
  }

  /** Checks the file again, for when the check could not be done. */
  recheck(): void {
    if (this.bundleText()) this.check();
  }

  /** Copies the errors as a message the teacher can paste into their agent. */
  copyErrors(): void {
    const lines = this.errors().map(issue => `- ${issue.path}: ${issue.message}`);
    const text = [this.i18n.t('calibrationFlow.bundle.clipboardHeader'), ...lines].join('\n');
    navigator.clipboard.writeText(text).then(
      () => this.toast.success(this.i18n.t('calibrationFlow.bundle.copied')),
      () => this.toast.warning(this.i18n.t('calibrationFlow.bundle.copyFailed')),
    );
  }

  /** Creates the draft and opens its review; pressing it again meanwhile does nothing. */
  create(): void {
    if (!this.valid() || this.creating() || !this.canWrite()) return;
    const courseId = this.courseId();
    this.creating.set(true);
    this.problem.set(null);
    this.keys
      .send(this.bundleText(), key => this.api.create(courseId, this.bundle(), key))
      .pipe(
        finalize(() => this.creating.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: created => {
          void this.router.navigate([
            '/courses',
            courseId,
            'ai-consumption',
            'calibration',
            'review',
            created.draft_id,
          ]);
        },
        error: (failure: unknown) => this.createFailed(failure),
      });
  }

  private load(text: string): void {
    try {
      this.bundle.set(JSON.parse(text));
    } catch {
      this.problem.set('notJson');
      return;
    }
    this.bundleText.set(text);
    this.check();
  }

  private check(): void {
    this.checking.set(true);
    this.problem.set(null);
    this.api
      .validate(this.courseId(), this.bundle())
      .pipe(
        finalize(() => this.checking.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: result => {
          this.errors.set(result.errors ?? []);
          this.warnings.set(result.warnings ?? []);
          this.valid.set(result.valid && (result.errors ?? []).length === 0);
        },
        error: (failure: unknown) =>
          this.problem.set(failureAnswer(failure)?.status === 403 ? 'forbidden' : 'check'),
      });
  }

  private createFailed(failure: unknown): void {
    const status = failureAnswer(failure)?.status;
    const issues = bundleIssuesOf(failure);
    if (status === 422 && issues.length > 0) {
      // The server found what the check did not: the file is not valid after all.
      this.errors.set(issues);
      this.valid.set(false);
      return;
    }
    this.problem.set(status === 409 ? 'conflict' : status === 403 ? 'forbidden' : 'create');
  }

  private reset(): void {
    this.fileName.set('');
    this.bundleText.set('');
    this.bundle.set(null);
    this.errors.set([]);
    this.warnings.set([]);
    this.valid.set(false);
    this.problem.set(null);
  }

  private rows(issues: readonly BundleIssue[]): IssueRow[] {
    const label = (name: string): string => this.i18n.t(`calibrationFlow.bundle.place.${name}`);
    return issues.map(issue => ({
      place: describeIssuePlace(issue.path, label),
      path: issue.path,
      message: issue.message,
    }));
  }
}
