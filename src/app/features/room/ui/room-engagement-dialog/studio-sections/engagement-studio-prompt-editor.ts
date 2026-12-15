import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';

@Component({
  selector: 'app-engagement-studio-prompt-editor',
  imports: [MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-tone]': 'tone()' },
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      --prompt-container: var(--activity-hot-seat-container);
      --prompt-ink: var(--activity-hot-seat-on-container);
    }

    :host([data-tone='story']) {
      --prompt-container: var(--activity-story-container);
      --prompt-ink: var(--activity-story-on-container);
    }

    .prompt-panel {
      display: grid;
      gap: var(--sp-s);
      padding: var(--sp-m);
      border-radius: var(--r-xl);
      background: var(--prompt-container);
      color: var(--prompt-ink);
    }

    .prompt-label {
      font-size: var(--mat-sys-label-large-size);
      font-weight: 500;
    }

    .prompt-copy {
      margin: 0;
      overflow-wrap: anywhere;
      font-weight: var(--type-title-emphasized);
      font-size: var(--mat-sys-title-medium-size);
      line-height: var(--mat-sys-title-medium-line-height);
    }

    .prompt-field {
      min-inline-size: 0;
      width: 100%;
    }

    textarea {
      font-size: max(1rem, 16px);
    }

    .prompt-actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--sp-xs);
    }

    button[matButton] {
      min-block-size: var(--touch-min, 48px);
    }

    .replace-copy {
      margin: 0;
      font-size: var(--mat-sys-body-small-size);
    }
  `,
  template: `
    <div class="prompt-panel">
      @if (editing()) {
        <mat-form-field class="prompt-field" appearance="outline">
          <mat-label>{{ label() }}</mat-label>
          <textarea
            #editor
            matInput
            [id]="fieldId()"
            dir="auto"
            rows="3"
            [attr.maxlength]="maxLength()"
            [value]="value()"
            (input)="changeText(editor.value)"
          ></textarea>
          <mat-hint align="end">{{ value().length }}/{{ maxLength() }}</mat-hint>
        </mat-form-field>
        <div class="prompt-actions">
          <button type="button" matButton="tonal" (click)="finishEdit()">Done</button>
        </div>
      } @else {
        <span class="prompt-label">{{ label() }}</span>
        <p class="prompt-copy" dir="auto">
          {{ value().trim() || emptyText() }}
        </p>
        <div class="prompt-actions">
          <button #editButton type="button" matButton="text" (click)="startEdit()">
            <mat-icon aria-hidden="true">edit</mat-icon>
            {{ editLabel() }}
          </button>
          @if (canShuffle() && !confirmingReplacement()) {
            <button type="button" matButton="text" (click)="requestShuffle()">
              <mat-icon aria-hidden="true">shuffle</mat-icon>
              {{ shuffleLabel() }}
            </button>
          }
        </div>
        @if (confirmingReplacement() && canShuffle()) {
          <p class="replace-copy" role="status">Shuffle will replace your edits.</p>
          <div class="prompt-actions">
            <button #keepButton type="button" matButton="tonal" (click)="keepEdits()">
              Keep edits
            </button>
            <button type="button" matButton="text" (click)="replaceWithSuggestion()">
              Replace
            </button>
          </div>
        }
      }
    </div>
  `,
})
export class EngagementStudioPromptEditor {
  private readonly injector = inject(Injector);
  private readonly editor = viewChild<ElementRef<HTMLTextAreaElement>>('editor');
  private readonly editButton = viewChild<ElementRef<HTMLButtonElement>>('editButton');
  private readonly keepButton = viewChild<ElementRef<HTMLButtonElement>>('keepButton');

  readonly tone = input.required<'hot-seat' | 'story'>();
  readonly fieldId = input.required<string>();
  readonly label = input.required<string>();
  readonly editLabel = input.required<string>();
  readonly shuffleLabel = input.required<string>();
  readonly emptyText = input.required<string>();
  readonly maxLength = input.required<number>();
  readonly value = input.required<string>();
  readonly canShuffle = input(false);
  readonly valueChange = output<string>();
  readonly shuffle = output<void>();

  protected readonly editing = signal(false);
  protected readonly confirmingReplacement = signal(false);
  private readonly manualValue = signal<string | null>(null);

  protected startEdit(): void {
    this.confirmingReplacement.set(false);
    this.editing.set(true);
    afterNextRender(() => this.editor()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  protected finishEdit(): void {
    this.editing.set(false);
    this.focusEditButton();
  }

  protected changeText(text: string): void {
    this.manualValue.set(text);
    this.valueChange.emit(text);
  }

  protected requestShuffle(): void {
    if (!this.canShuffle()) return;
    if (this.manualValue() !== this.value() || !this.value().trim()) {
      this.shuffle.emit();
      return;
    }
    this.confirmingReplacement.set(true);
    afterNextRender(() => this.keepButton()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  protected keepEdits(): void {
    this.confirmingReplacement.set(false);
    this.focusEditButton();
  }

  protected replaceWithSuggestion(): void {
    if (!this.canShuffle()) return;
    this.manualValue.set(null);
    this.confirmingReplacement.set(false);
    this.shuffle.emit();
    this.focusEditButton();
  }

  private focusEditButton(): void {
    afterNextRender(() => this.editButton()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }
}
