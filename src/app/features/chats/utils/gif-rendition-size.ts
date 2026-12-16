/** Never reserve a thumbnail or still using a different rendition's dimensions. */
export function gifRenditionSize(
  measuredUrl: string,
  renderedUrl: string,
  width: number | null | undefined,
  height: number | null | undefined,
): { width: number | null; height: number | null } {
  const valid = (value: number | null | undefined): value is number =>
    typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 8192;
  return measuredUrl === renderedUrl && valid(width) && valid(height)
    ? { width, height }
    : { width: null, height: null };
}
