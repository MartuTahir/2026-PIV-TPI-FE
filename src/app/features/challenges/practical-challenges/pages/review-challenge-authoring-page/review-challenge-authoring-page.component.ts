import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
  computed,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { TPipe } from '../../../../../core/i18n';
import { ToastService } from '../../../../../core/services/toast.service';
import {
  GenericButton,
  GenericButtonStyle,
  GenericInput,
  GenericTitle,
  GenericSpinner,
} from '@2026-p4-fe/ui';
import { ReviewChallengeAuthoringService, ReviewChallengeRequest } from '../../data-access/review-challenge-authoring.service';

@Component({
  selector: 'app-review-challenge-authoring-page',
  standalone: true,
  imports: [
    CommonModule,
    TPipe,
    GenericButton,
    GenericButtonStyle,
    GenericInput,
    GenericTitle,
    GenericSpinner,
  ],
  template: `
    <div class="authoring-screen">
      <header class="page-header">
        <generic-title [level]="1">{{ 'reviewAuthoring.title' | t }}</generic-title>
        <div class="actions">
          <generic-button
            variant="ghost"
            size="md"
            (click)="goBack()"
          >
            {{ 'common.cancel' | t }}
          </generic-button>
          <generic-button
            variant="primary"
            size="md"
            [disabled]="saving() || !canSave()"
            (click)="save()"
          >
            @if (saving()) {
              <generic-spinner size="sm" />
            } @else {
              {{ 'common.save' | t }}
            }
          </generic-button>
        </div>
      </header>

      <main class="page-content">
        <section class="form-section">
          <generic-input
            [label]="'reviewAuthoring.titleLabel' | t"
            [required]="true"
            [value]="title()"
            (valueChange)="title.set($event)"
          />
          <generic-input
            [label]="'reviewAuthoring.descriptionLabel' | t"
            [required]="true"
            [value]="description()"
            (valueChange)="description.set($event)"
          />
        </section>

        <div class="files-grid">
          <section class="file-group">
            <h3>{{ 'reviewAuthoring.originalFilesLabel' | t }}</h3>
            <generic-input
              [label]="'reviewAuthoring.uploadFilesLabel' | t"
              accept="text/plain, .java, .py, .cpp, .cs"
              (valueChange)="onFilesSelected($event, 'original')"
            />
            <ul class="file-list">
              @for (path of originalFilesPaths(); track path) {
                <li>{{ path }} <button genericButton variant="ghost" (click)="removeFile('original', path)">×</button></li>
              }
            </ul>
          </section>

          <section class="file-group">
            <h3>{{ 'reviewAuthoring.modifiedFilesLabel' | t }}</h3>
            <generic-input
              [label]="'reviewAuthoring.uploadFilesLabel' | t"
              accept="text/plain, .java, .py, .cpp, .cs"
              (valueChange)="onFilesSelected($event, 'modified')"
            />
            <ul class="file-list">
              @for (path of modifiedFilesPaths(); track path) {
                <li>{{ path }} <button genericButton variant="ghost" (click)="removeFile('modified', path)">×</button></li>
              }
            </ul>
          </section>
        </div>
      </main>
    </div>
  `,
  styles: `
    .authoring-screen {
      display: flex;
      flex-direction: column;
      gap: 2rem;
      padding: 2rem;
      max-width: 1200px;
      margin: 0 auto;
    }
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px solid var(--tpi-border);
      padding-bottom: 1rem;
    }
    .actions {
      display: flex;
      gap: 1rem;
    }
    .page-content {
      display: flex;
      flex-direction: column;
      gap: 2rem;
    }
    .form-section {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }
    .files-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 2rem;
    }
    .file-group {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      padding: 1.5rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-md);
      background: var(--tpi-surface);
    }
    .file-input {
      margin-bottom: 1rem;
    }
    .file-list {
      list-style: none;
      padding: 0;
      margin: 0;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .file-list li {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.5rem;
      background: var(--tpi-bg);
      border-radius: var(--tpi-radius-sm);
      font-size: 0.875rem;
    }
    .file-list button {
      background: none;
      border: none;
      color: var(--tpi-danger);
      cursor: pointer;
      font-size: 1.2rem;
      line-height: 1;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewChallengeAuthoringPageComponent {
  private readonly service = inject(ReviewChallengeAuthoringService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);

  readonly title = signal('');
  readonly description = signal('');
  
  readonly originalFiles = signal<Record<string, string>>({});
  readonly modifiedFiles = signal<Record<string, string>>({});

  readonly originalFilesPaths = computed(() => Object.keys(this.originalFiles()));
  readonly modifiedFilesPaths = computed(() => Object.keys(this.modifiedFiles()));

  readonly saving = signal(false);

  readonly canSave = computed(() => {
    return this.title().trim().length > 0 && 
           this.description().trim().length > 0 && 
           this.originalFilesPaths().length > 0 && 
           this.modifiedFilesPaths().length > 0;
  });

  async onFilesSelected(event: Event, type: 'original' | 'modified') {
    const input = event.target as HTMLInputElement;
    if (!input.files) return;

    const files = Array.from(input.files);
    const newFiles: Record<string, string> = {};

    await Promise.all(files.map(async file => {
      const content = await file.text();
      newFiles[file.name] = content;
    }));

    if (type === 'original') {
      this.originalFiles.update(prev => ({ ...prev, ...newFiles }));
    } else {
      this.modifiedFiles.update(prev => ({ ...prev, ...newFiles }));
    }
  }

  removeFile(type: 'original' | 'modified', path: string) {
    if (type === 'original') {
      this.originalFiles.update(prev => {
        const next = { ...prev };
        delete next[path];
        return next;
      });
    } else {
      this.modifiedFiles.update(prev => {
        const next = { ...prev };
        delete next[path];
        return next;
      });
    }
  }

  save() {
    this.saving.set(true);
    const request: ReviewChallengeRequest = {
      title: this.title(),
      description: this.description(),
      files_original: this.originalFiles(),
      files_modified: this.modifiedFiles(),
    };

    this.service.createChallenge(request).subscribe({
      next: (response) => {
        this.toast.success(this.i18n.t('common.saveSuccess'));
        this.saving.set(false);
        this.router.navigate(['/challenges']);
      },
      error: (err) => {
        this.toast.error(this.i18n.t('common.saveError'));
        this.saving.set(false);
      },
    });
  }

  goBack() {
    this.router.navigate(['/challenges']);
  }
}
