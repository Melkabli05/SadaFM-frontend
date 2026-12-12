import { describe, expect, it } from 'vitest';
import { isRecord } from './record.utils';

describe('isRecord', () => {
  it('accepts object records and rejects arrays and primitives', () => {
    expect(isRecord({ id: 'room-1' })).toBe(true);
    expect(isRecord([])).toBe(false);
    expect(isRecord(null)).toBe(false);
    expect(isRecord('room-1')).toBe(false);
  });
});
