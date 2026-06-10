import { describe, it, expect } from 'vitest'
import { formatIdentityKey } from './formatIdentityKey'
import type { IdentityKey, ComponentType } from '@/types/drawing-table.types'

describe('formatIdentityKey', () => {
  describe('Non-instrument components', () => {
    it('formats component with size and seq', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'VBALU-001',
        size: '2',
        seq: 1
      }
      const result = formatIdentityKey(key, 'valve')
      expect(result).toBe('VBALU-001 2"')
    })

    it('formats component with fractional size', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'EL90-150',
        size: '1X2',
        seq: 2
      }
      const result = formatIdentityKey(key, 'fitting')
      expect(result).toBe('EL90-150 1/2"')
    })

    it('omits size when NOSIZE', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'SUPPORT-001',
        size: 'NOSIZE',
        seq: 1
      }
      const result = formatIdentityKey(key, 'support')
      expect(result).toBe('SUPPORT-001')
    })

    it('handles seq values greater than 1', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'VBALU-001',
        size: '2',
        seq: 42
      }
      const result = formatIdentityKey(key, 'valve')
      expect(result).toBe('VBALU-001 2"')
    })
  })

  describe('Instrument components', () => {
    it('formats instrument without seq suffix', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'ME-55402',
        size: '1X2',
        seq: 1
      }
      const result = formatIdentityKey(key, 'instrument')
      expect(result).toBe('ME-55402 1/2"')
    })

    it('formats instrument with NOSIZE', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'ME-55402',
        size: 'NOSIZE',
        seq: 1
      }
      const result = formatIdentityKey(key, 'instrument')
      expect(result).toBe('ME-55402')
    })

    it('formats instrument with numeric size', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'PT-100',
        size: '2',
        seq: 1
      }
      const result = formatIdentityKey(key, 'instrument')
      expect(result).toBe('PT-100 2"')
    })
  })

  describe('Pipe aggregate components', () => {
    it('formats pipe aggregate with numeric size', () => {
      const key = { pipe_id: 'DWG-001-8-PIPE-AGG' } as unknown as IdentityKey
      const result = formatIdentityKey(key, 'pipe')
      expect(result).toBe('8"')
    })

    it('formats pipe aggregate with fractional size 3X4 as 3/4"', () => {
      const key = { pipe_id: 'DWG-001-3X4-PIPE-AGG' } as unknown as IdentityKey
      const result = formatIdentityKey(key, 'pipe')
      expect(result).toBe('3/4"')
    })

    it('formats pipe aggregate with fractional size 1X2 as 1/2"', () => {
      const key = { pipe_id: 'DWG-001-1X2-PIPE-AGG' } as unknown as IdentityKey
      const result = formatIdentityKey(key, 'pipe')
      expect(result).toBe('1/2"')
    })

    it('formats threaded pipe aggregate with fractional size', () => {
      const key = { pipe_id: 'DWG-001-3X4-THRD-AGG' } as unknown as IdentityKey
      const result = formatIdentityKey(key, 'threaded_pipe')
      expect(result).toBe('3/4"')
    })
  })

  describe('Edge cases', () => {
    it('handles empty size string as NOSIZE', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'MISC-001',
        size: '',
        seq: 1
      }
      const result = formatIdentityKey(key, 'misc_component')
      expect(result).toBe('MISC-001')
    })

    it('trims extra whitespace from result', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'VBALU-001',
        size: 'NOSIZE',
        seq: 1
      }
      const result = formatIdentityKey(key, 'valve')
      expect(result).toBe('VBALU-001')
      expect(result).not.toContain('  ') // No double spaces
    })

    it('handles all component types correctly', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'TEST-001',
        size: '2',
        seq: 1
      }

      const nonInstrumentTypes: ComponentType[] = [
        'spool', 'field_weld', 'support', 'valve', 'fitting',
        'flange', 'tubing', 'hose', 'misc_component', 'threaded_pipe', 'pipe'
      ]

      nonInstrumentTypes.forEach(type => {
        const result = formatIdentityKey(key, type)
        expect(result).toBe('TEST-001 2"')
      })

      const instrumentResult = formatIdentityKey(key, 'instrument')
      expect(instrumentResult).toBe('TEST-001 2"')
    })
  })

  describe('Size display formatting', () => {
    it('adds inch symbol for numeric sizes on non-instruments', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'VBALU-001',
        size: '2',
        seq: 1
      }
      const result = formatIdentityKey(key, 'valve')
      expect(result).toContain('2"')
    })

    it('adds inch symbol for numeric sizes on instruments', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'ME-55402',
        size: '1',
        seq: 1
      }
      const result = formatIdentityKey(key, 'instrument')
      expect(result).toContain('1"')
    })

    it('converts fractional sizes from NXM to N/M" format', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'VBALU-001',
        size: '1X2',
        seq: 1
      }
      const result = formatIdentityKey(key, 'valve')
      expect(result).toBe('VBALU-001 1/2"')
    })

    it('converts 3X4 fractional size to 3/4"', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'VBALU-001',
        size: '3X4',
        seq: 1
      }
      const result = formatIdentityKey(key, 'valve')
      expect(result).toBe('VBALU-001 3/4"')
    })

    it('keeps reducer sizes as-is (larger X smaller)', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'EL90-150',
        size: '8X6',
        seq: 1
      }
      const result = formatIdentityKey(key, 'fitting')
      expect(result).toBe('EL90-150 8X6')
    })
  })

  describe('formatIdentityKey with totalCount', () => {
    it('shows "1 of 2" format when totalCount is 2', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'VBALU-001',
        size: '2',
        seq: 1
      }
      const result = formatIdentityKey(key, 'valve', 2)
      expect(result).toBe('VBALU-001 2" 1 of 2')
    })

    it('shows clean format when totalCount is 1', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'VBALU-001',
        size: '2',
        seq: 1
      }
      const result = formatIdentityKey(key, 'valve', 1)
      expect(result).toBe('VBALU-001 2"')
    })

    it('shows clean format when totalCount is undefined', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'VBALU-001',
        size: '2',
        seq: 1
      }
      const result = formatIdentityKey(key, 'valve')
      expect(result).toBe('VBALU-001 2"')
    })

    it('handles multiple instances with fractional size', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'EL90-150',
        size: '1X2',
        seq: 2
      }
      const result = formatIdentityKey(key, 'fitting', 3)
      expect(result).toBe('EL90-150 1/2" 2 of 3')
    })

    it('handles NOSIZE with totalCount', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'SUPPORT-001',
        size: 'NOSIZE',
        seq: 1
      }
      const result = formatIdentityKey(key, 'support', 5)
      expect(result).toBe('SUPPORT-001 1 of 5')
    })

    it('ignores totalCount for instruments', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'ME-55402',
        size: '1X2',
        seq: 1
      }
      const result = formatIdentityKey(key, 'instrument', 2)
      expect(result).toBe('ME-55402 1/2"')
    })
  })

  describe('Trim drawing components (nozzle in identity)', () => {
    it('prefixes the nozzle for trim-sourced valves', () => {
      const key: IdentityKey = {
        drawing_norm: 'D929.TRIM',
        commodity_code: 'VGATU-CSCCFLR01D-002',
        size: '2',
        seq: 1,
        nozzle: 'L1A'
      }
      const result = formatIdentityKey(key, 'valve')
      expect(result).toBe('L1A — VGATU-CSCCFLR01D-002 2"')
    })

    it('prefixes the nozzle for trim-sourced instruments', () => {
      const key: IdentityKey = {
        drawing_norm: 'D929.TRIM',
        commodity_code: 'LIT-94001.1',
        size: '2',
        seq: 1,
        nozzle: 'L1A'
      }
      const result = formatIdentityKey(key, 'instrument')
      expect(result).toBe('L1A — LIT-94001.1 2"')
    })

    it('keeps seq-of-total suffix within a nozzle', () => {
      const key: IdentityKey = {
        drawing_norm: 'E929.TRIM',
        commodity_code: 'FWNABLIRACR1457',
        size: '2',
        seq: 2,
        nozzle: 'E1'
      }
      const result = formatIdentityKey(key, 'flange', 2)
      expect(result).toBe('E1 — FWNABLIRACR1457 2" 2 of 2')
    })

    it('does not prefix when nozzle is absent', () => {
      const key: IdentityKey = {
        drawing_norm: 'P-001',
        commodity_code: 'VBALU-001',
        size: '2',
        seq: 1
      }
      const result = formatIdentityKey(key, 'valve')
      expect(result).toBe('VBALU-001 2"')
    })
  })
})
