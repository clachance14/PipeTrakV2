import { describe, it, expect } from 'vitest';
import { buildIdentityKey, buildIdentityLookupKey } from './component-builder';

describe('buildIdentityKey', () => {
  it('builds sequence identity without nozzle for iso-sourced components', () => {
    const key = buildIdentityKey('valve', 'P-001', 'VGATU-001', '2', 3);
    expect(key).toEqual({
      drawing_norm: 'P-001',
      commodity_code: 'VGATU-001',
      size: '2',
      seq: 3,
    });
  });

  it('includes nozzle for trim-sourced exploded components', () => {
    const key = buildIdentityKey('valve', 'D929.TRIM', 'VGATU-CSCCFLR01D-002', '2', 1, 'L1A');
    expect(key).toEqual({
      drawing_norm: 'D929.TRIM',
      commodity_code: 'VGATU-CSCCFLR01D-002',
      size: '2',
      nozzle: 'L1A',
      seq: 1,
    });
  });

  it('includes nozzle for trim-sourced instruments with seq pinned to 1', () => {
    const key = buildIdentityKey('instrument', 'D929.TRIM', 'LIT-94001.1', '2', 5, 'L1A');
    expect(key).toEqual({
      drawing_norm: 'D929.TRIM',
      commodity_code: 'LIT-94001.1',
      size: '2',
      nozzle: 'L1A',
      seq: 1,
    });
  });

  it('ignores nozzle for unique-id types', () => {
    const key = buildIdentityKey('spool', 'P-001', 'P-001-SPOOL1', undefined, 1, 'L1A');
    expect(key).toEqual({ spool_id: 'P-001-SPOOL1' });
  });

  it('ignores nozzle for aggregate pipe types', () => {
    const key = buildIdentityKey('pipe', 'P-001', 'CMDTY', '2', 1, 'L1A');
    expect(key).toEqual({ pipe_id: 'P-001-2-CMDTY-AGG' });
  });

  it('treats null nozzle the same as absent', () => {
    const key = buildIdentityKey('valve', 'P-001', 'VGATU-001', '2', 2, null);
    expect(key).toEqual({
      drawing_norm: 'P-001',
      commodity_code: 'VGATU-001',
      size: '2',
      seq: 2,
    });
  });
});

describe('buildIdentityLookupKey', () => {
  it('produces identical lookup keys regardless of property order', () => {
    const a = buildIdentityLookupKey('valve', {
      seq: 1, nozzle: 'L1A', size: '2', commodity_code: 'X', drawing_norm: 'D',
    });
    const b = buildIdentityLookupKey('valve', {
      drawing_norm: 'D', commodity_code: 'X', size: '2', nozzle: 'L1A', seq: 1,
    });
    expect(a).toBe(b);
  });

  it('distinguishes same commodity on different nozzles', () => {
    const a = buildIdentityLookupKey('valve', {
      drawing_norm: 'D', commodity_code: 'X', size: '2', nozzle: 'L1A', seq: 1,
    });
    const b = buildIdentityLookupKey('valve', {
      drawing_norm: 'D', commodity_code: 'X', size: '2', nozzle: 'L1B', seq: 1,
    });
    expect(a).not.toBe(b);
  });
});
