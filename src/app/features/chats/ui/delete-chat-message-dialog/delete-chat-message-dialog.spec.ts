import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import { DeleteChatMessageDialog } from './delete-chat-message-dialog';

describe('DeleteChatMessageDialog', () => {
  it.each([true, false])(
    'shows the scope chooser only when both scopes are permitted (%s)',
    (everyone) => {
      const close = vi.fn();
      TestBed.configureTestingModule({
        imports: [DeleteChatMessageDialog],
        providers: [
          {
            provide: MAT_DIALOG_DATA,
            useValue: { canDeleteForMe: true, canDeleteForEveryone: everyone },
          },
          { provide: MatDialogRef, useValue: { close, _closeInteractionType: null } },
        ],
      });
      const fixture = TestBed.createComponent(DeleteChatMessageDialog);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('h2')?.textContent).toBe(
        everyone ? 'Delete message?' : 'Delete for me?',
      );
      expect(host.textContent?.includes('Delete for everyone')).toBe(everyone);
      expect(host.textContent).toContain('Delete for me');
    },
  );
});
