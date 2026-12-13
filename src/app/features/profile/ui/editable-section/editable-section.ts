import {
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  untracked,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { SectionHeader } from '../../../../shared/ui/section-header/section-header';

const FOCUSABLE_SELECTOR =
  'input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), [role="combobox"]:not([aria-disabled="true"]), button:not([disabled]), [tabindex]:not([tabindex="-1"])';

@Component({
  selector: 'app-editable-section',
  imports: [AppButton, MatIconModule, SectionHeader],
  templateUrl: './editable-section.html',
  styleUrl: './editable-section.scss',
  host: {
    '(keydown)': 'onKeydown($event)',
  },
})
export class EditableSection {
  private readonly destroyRef = inject(DestroyRef);
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly sectionTitle = input.required<string>();
  readonly sectionId = input<string>('');
  readonly editing = input(false);
  readonly editable = input(true);
  readonly dirty = input(false);
  readonly saving = input(false);
  readonly canSave = input(true);
  readonly errorMessage = input<string | null>(null);
  readonly savedMessage = input<string | null>(null);
  readonly editLabel = input('Edit');
  readonly saveLabel = input('Save');

  readonly editingChange = output<boolean>();
  readonly saved = output<void>();
  readonly cancelled = output<void>();
  readonly retried = output<void>();

  private previousEditing = false;
  private destroyed = false;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
    });

    effect(() => {
      const isEditing = this.editing();
      const wasEditing = this.previousEditing;
      this.previousEditing = isEditing;

      if (!wasEditing && isEditing) {
        queueMicrotask(() => {
          if (this.destroyed) return;
          const container =
            this.hostRef.nativeElement.querySelector<HTMLElement>('[data-edit-body]');
          const first = container?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
          first?.focus();
        });
      } else if (wasEditing && !isEditing) {
        queueMicrotask(() => {
          if (this.destroyed) return;
          untracked(() => {
            if (this.editable()) {
              this.hostRef.nativeElement
                .querySelector<HTMLButtonElement>('[data-edit-btn] button')
                ?.focus();
            }
          });
        });
      }
    });
  }

  onEditClick(): void {
    if (!this.editable()) return;
    this.editingChange.emit(true);
  }

  onDoneClick(): void {
    if (this.saving() || this.dirty()) return;
    this.editingChange.emit(false);
  }

  onCancelClick(): void {
    if (this.saving()) return;
    this.cancelled.emit();
  }

  onSaveClick(): void {
    if (this.saving() || !this.dirty() || !this.canSave()) return;
    this.saved.emit();
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape') return;
    if (!this.editing() || this.saving() || this.dirty()) return;
    event.stopPropagation();
    this.editingChange.emit(false);
  }
}
