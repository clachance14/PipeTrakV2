import { describe, it, expect } from 'vitest';
import { computeWeldStatus } from './weld-status';

describe('computeWeldStatus', () => {
  describe('rejected status', () => {
    it('returns "rejected" when status is rejected', () => {
      expect(computeWeldStatus({ status: 'rejected', nde_required: false, nde_result: null })).toBe('rejected');
    });

    it('returns "rejected" even when nde_required is true (rejected takes precedence)', () => {
      expect(computeWeldStatus({ status: 'rejected', nde_required: true, nde_result: null })).toBe('rejected');
    });
  });

  describe('accepted status', () => {
    it('returns "accepted" when status is accepted', () => {
      expect(computeWeldStatus({ status: 'accepted', nde_required: false, nde_result: null })).toBe('accepted');
    });
  });

  describe('pending_nde status', () => {
    it('returns "pending_nde" when active + nde_required + nde_result is null', () => {
      expect(computeWeldStatus({ status: 'active', nde_required: true, nde_result: null })).toBe('pending_nde');
    });
  });

  describe('active status', () => {
    it('returns "active" when active + nde_required + nde_result is PASS (result received)', () => {
      expect(computeWeldStatus({ status: 'active', nde_required: true, nde_result: 'PASS' })).toBe('active');
    });

    it('returns "active" when active + nde_required + nde_result is FAIL (fail is not pending)', () => {
      expect(computeWeldStatus({ status: 'active', nde_required: true, nde_result: 'FAIL' })).toBe('active');
    });

    it('returns "active" when active + nde_required is false', () => {
      expect(computeWeldStatus({ status: 'active', nde_required: false, nde_result: 'PASS' })).toBe('active');
    });

    it('returns "active" when active + nde_required is false + nde_result is null (not required so not pending)', () => {
      expect(computeWeldStatus({ status: 'active', nde_required: false, nde_result: null })).toBe('active');
    });
  });
});
