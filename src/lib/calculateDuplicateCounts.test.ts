import { describe, it, expect } from 'vitest'
import { calculateDuplicateCounts } from './calculateDuplicateCounts'

describe('calculateDuplicateCounts', () => {
  it('returns empty Map for empty array', () => {
    const result = calculateDuplicateCounts([])
    expect(result.size).toBe(0)
  })

  it('returns count of 1 for single component', () => {
    const components = [{
      identity_key: {
        drawing_norm: 'P-001',
        commodity_code: 'VBALU-001',
        size: '2',
        seq: 1
      }
    }]

    const result = calculateDuplicateCounts(components)
    expect(result.size).toBe(1)
    expect(result.get('P-001|VBALU-001|2')).toBe(1)
  })

  it('returns count of 2 for two identical components', () => {
    const components = [
      {
        identity_key: {
          drawing_norm: 'P-001',
          commodity_code: 'G4G-1412-05AA-001-6-6',
          size: '6',
          seq: 1
        }
      },
      {
        identity_key: {
          drawing_norm: 'P-001',
          commodity_code: 'G4G-1412-05AA-001-6-6',
          size: '6',
          seq: 2
        }
      }
    ]

    const result = calculateDuplicateCounts(components)
    expect(result.get('P-001|G4G-1412-05AA-001-6-6|6')).toBe(2)
  })

  it('counts components separately across different drawings', () => {
    const components = [
      {
        identity_key: {
          drawing_norm: 'P-001',
          commodity_code: 'VBALU-001',
          size: '2',
          seq: 1
        }
      },
      {
        identity_key: {
          drawing_norm: 'P-002',
          commodity_code: 'VBALU-001',
          size: '2',
          seq: 1
        }
      }
    ]

    const result = calculateDuplicateCounts(components)
    expect(result.get('P-001|VBALU-001|2')).toBe(1)
    expect(result.get('P-002|VBALU-001|2')).toBe(1)
    expect(result.size).toBe(2)
  })

  it('handles NOSIZE components correctly', () => {
    const components = [
      {
        identity_key: {
          drawing_norm: 'P-001',
          commodity_code: 'EQUIP-001',
          size: 'NOSIZE',
          seq: 1
        }
      },
      {
        identity_key: {
          drawing_norm: 'P-001',
          commodity_code: 'EQUIP-001',
          size: 'NOSIZE',
          seq: 2
        }
      }
    ]

    const result = calculateDuplicateCounts(components)
    expect(result.get('P-001|EQUIP-001|NOSIZE')).toBe(2)
  })

  it('groups trim components per nozzle, not per drawing', () => {
    const valve = (nozzle: string, seq: number) => ({
      identity_key: {
        drawing_norm: 'D929.TRIM',
        commodity_code: 'VGATU-CSCCFLR01D-002',
        size: '2',
        seq,
        nozzle
      }
    })
    const components = [valve('L1A', 1), valve('L1B', 1), valve('P1', 1)]

    const result = calculateDuplicateCounts(components)
    expect(result.get('D929.TRIM|VGATU-CSCCFLR01D-002|2|L1A')).toBe(1)
    expect(result.get('D929.TRIM|VGATU-CSCCFLR01D-002|2|L1B')).toBe(1)
    expect(result.get('D929.TRIM|VGATU-CSCCFLR01D-002|2')).toBeUndefined()
  })

  it('counts duplicates within one nozzle', () => {
    const flange = (seq: number) => ({
      identity_key: {
        drawing_norm: 'E929.TRIM',
        commodity_code: 'FWNABLIRACR1457',
        size: '2',
        seq,
        nozzle: 'E1'
      }
    })

    const result = calculateDuplicateCounts([flange(1), flange(2)])
    expect(result.get('E929.TRIM|FWNABLIRACR1457|2|E1')).toBe(2)
  })
})
