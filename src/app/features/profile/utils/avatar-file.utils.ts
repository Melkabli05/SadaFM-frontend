export function isValidImageSignature(bytes: Uint8Array, contentType: string): boolean {
  if (bytes.length < 4) return false;

  if (contentType === 'image/jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }

  if (contentType === 'image/png') {
    return (
      bytes.length > 7 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }

  return false;
}

export function validateAvatarFileSignature(
  file: File,
  callbacks: {
    readonly onValid: () => void;
    readonly onError: (message: string) => void;
  },
): void {
  const reader = new FileReader();
  reader.onload = (event) => {
    const buffer = event.target?.result;
    if (!buffer || !(buffer instanceof ArrayBuffer)) {
      callbacks.onError("Couldn't read that file.");
      return;
    }

    if (!isValidImageSignature(new Uint8Array(buffer), file.type)) {
      callbacks.onError('Please pick a valid JPEG or PNG.');
      return;
    }

    callbacks.onValid();
  };
  reader.onerror = () => {
    callbacks.onError("Couldn't read that file.");
  };
  reader.readAsArrayBuffer(file);
}
