import { PathKind, required, SchemaPath, SchemaPathRules, validate } from '@angular/forms/signals';

// ASCII/C1 control characters (preserving \n and \t when allowNewlines is enabled),
// invisible/zero-width/bidi-override characters, and blank Unicode filler characters.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_WITHOUT_NEWLINE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;
// eslint-disable-next-line no-control-regex
const ALL_CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F]/g;
const INVISIBLE_AND_BLANK_CHARS =
  // eslint-disable-next-line no-misleading-character-class
  /[\u00AD\u034F\u061C\u115F\u1160\u180E\u200B\u200E-\u200F\u202A-\u202E\u2060-\u206F\u2800\u3164\uFEFF\uFFA0]/g;
const JOINERS_ONLY = /[\u200C\u200D]/g;

export function sanitizeUserText(
  value: string,
  options?: { readonly allowNewlines?: boolean },
): string {
  const normalized = value.replace(/\r\n?/g, '\n');
  const withoutControls = options?.allowNewlines
    ? normalized.replace(CONTROL_CHARS_WITHOUT_NEWLINE, '')
    : normalized.replace(ALL_CONTROL_CHARS, ' ');
  return withoutControls.replace(INVISIBLE_AND_BLANK_CHARS, '').trim();
}

const BLOCKED_IMAGE_PATTERN =
  /(?:data:image\/|<img\b|!\[[^\]]*\]\([^)]+\)|https?:\/\/\S+\.(?:png|jpe?g|webp|gif|svg|bmp|avif)(?:[?#]\S*)?)/i;

export function containsBlockedImage(value: string): boolean {
  return BLOCKED_IMAGE_PATTERN.test(value);
}

export function blockPastedImage(event: ClipboardEvent): void {
  const clipboard = event.clipboardData;
  if (!clipboard) return;
  const hasImageFile =
    clipboard.files.length > 0 ||
    Array.from(clipboard.items).some(
      (item) => item.kind === 'file' || item.type.startsWith('image/'),
    );
  const pastedText = clipboard.getData('text/plain');
  if (hasImageFile || containsBlockedImage(pastedText)) {
    event.preventDefault();
  }
}

export function blockDroppedImage(event: DragEvent): void {
  if (event.dataTransfer?.files?.length) {
    event.preventDefault();
    return;
  }
  const droppedText = event.dataTransfer?.getData('text/plain') ?? '';
  if (containsBlockedImage(droppedText)) {
    event.preventDefault();
  }
}

export function isTrimmedNonEmpty(value: string): boolean {
  const cleaned = sanitizeUserText(value, { allowNewlines: true });
  return cleaned.replace(JOINERS_ONLY, '').trim().length > 0;
}

export function trimmedRequired<TPathKind extends PathKind = PathKind.Root>(
  path: SchemaPath<string, SchemaPathRules.Supported, TPathKind>,
  message: string,
): void {
  required(path, { message });
  validate(path, ({ value }) => {
    const current = value();
    return current.length === 0 || isTrimmedNonEmpty(current)
      ? undefined
      : { kind: 'whitespace', message };
  });
}

export function noBlankOnlyText<TPathKind extends PathKind = PathKind.Root>(
  path: SchemaPath<string, SchemaPathRules.Supported, TPathKind>,
  message: string,
  allowNewlines = false,
): void {
  validate(path, ({ value }) => {
    const current = value();
    if (current.length === 0) return undefined;
    const cleaned = sanitizeUserText(current, { allowNewlines });
    return cleaned.replace(JOINERS_ONLY, '').trim().length > 0
      ? undefined
      : { kind: 'whitespace', message };
  });
}
