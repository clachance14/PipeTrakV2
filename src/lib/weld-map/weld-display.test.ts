import { describe, it, expect } from 'vitest';
import { displayNumber, getWeldNumber } from './weld-display';

describe('displayNumber', () => {
  it('strips prefix and leading zeros', () => {
    expect(displayNumber('W-042')).toBe('42');
    expect(displayNumber('W-003')).toBe('3');
  });

  it('keeps repair dot notation', () => {
    expect(displayNumber('W-042.1')).toBe('42.1');
  });

  it('passes through bare numbers', () => {
    expect(displayNumber('123')).toBe('123');
  });

  it('falls back to 0 for non-numeric heads', () => {
    expect(displayNumber('W-abc')).toBe('0');
    expect(displayNumber('')).toBe('0');
  });
});

describe('getWeldNumber', () => {
  it('reads weld_number from identity_key', () => {
    expect(getWeldNumber({ identity_key: { weld_number: 'W-001' } })).toBe('W-001');
  });

  it('returns empty string for missing component', () => {
    expect(getWeldNumber(null)).toBe('');
    expect(getWeldNumber(undefined)).toBe('');
  });

  it('returns empty string for missing or non-string weld_number', () => {
    expect(getWeldNumber({ identity_key: {} })).toBe('');
    expect(getWeldNumber({ identity_key: null })).toBe('');
    expect(getWeldNumber({ identity_key: { weld_number: 42 } })).toBe('');
  });
});
