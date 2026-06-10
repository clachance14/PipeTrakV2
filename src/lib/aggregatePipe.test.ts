/**
 * Test Suite: aggregatePipe utilities
 *
 * Regression tests for aggregate threaded-pipe milestone display.
 *
 * Bug (2026-06-10 mobile audit): since the unified progress migration
 * (20251206155355), update_component_milestone stores partial milestone
 * values under the template name as a percent ("Fabricate": 50). The display
 * path still read only the legacy "_LF" key, so a saved value showed 0 after
 * reload while percent_complete moved. Template-name percent keys are
 * canonical; "_LF" absolute-footage keys are legacy fallback only.
 */

import { describe, it, expect } from 'vitest'
import {
  isAggregatePipe,
  getMilestonePercentValue,
  isMilestoneComplete,
  type MilestoneValueComponent,
} from './aggregatePipe'

const makeThreadedAgg = (
  milestones: Record<string, number | boolean>,
  totalLF = 5.2
): MilestoneValueComponent => ({
  component_type: 'threaded_pipe',
  identity_key: { pipe_id: 'A-89246-1-XYZ-AGG' },
  attributes: { total_linear_feet: totalLF },
  current_milestones: milestones,
})

describe('isAggregatePipe', () => {
  it('detects threaded_pipe with -AGG pipe_id', () => {
    expect(isAggregatePipe('threaded_pipe', { pipe_id: 'X-AGG' })).toBe(true)
  })

  it('rejects non-pipe component types', () => {
    expect(isAggregatePipe('spool', { pipe_id: 'X-AGG' })).toBe(false)
  })

  it('rejects pipe without -AGG suffix', () => {
    expect(isAggregatePipe('threaded_pipe', { pipe_id: 'X-1' })).toBe(false)
  })
})

describe('getMilestonePercentValue — aggregate threaded pipe', () => {
  it('reads the canonical template-name percent key when present', () => {
    const component = makeThreadedAgg({ Fabricate: 50, Fabricate_LF: 0 })
    expect(getMilestonePercentValue(component, 'Fabricate', true)).toBe(50)
  })

  it('falls back to legacy _LF absolute footage when no percent key exists', () => {
    const component = makeThreadedAgg({ Erect_LF: 2.6 }, 5.2)
    expect(getMilestonePercentValue(component, 'Erect', true)).toBe(50)
  })

  it('prefers the percent key over a stale _LF value', () => {
    const component = makeThreadedAgg({ Connect: 75, Connect_LF: 1.3 }, 5.2)
    expect(getMilestonePercentValue(component, 'Connect', true)).toBe(75)
  })

  it('returns 0 when neither key exists', () => {
    const component = makeThreadedAgg({})
    expect(getMilestonePercentValue(component, 'Support', true)).toBe(0)
  })

  it('returns 0 for legacy _LF when total linear feet is missing', () => {
    const component = makeThreadedAgg({ Erect_LF: 2.6 }, 0)
    expect(getMilestonePercentValue(component, 'Erect', true)).toBe(0)
  })
})

describe('getMilestonePercentValue — other components', () => {
  it('reads standard percent keys for regular components', () => {
    const component: MilestoneValueComponent = {
      component_type: 'spool',
      identity_key: { spool_id: 'SP-1', size: '2"', seq: 1 },
      current_milestones: { Receive: 100 },
    }
    expect(getMilestonePercentValue(component, 'Receive', false)).toBe(100)
  })
})

describe('isMilestoneComplete', () => {
  it('treats 100, 1, and true as complete', () => {
    expect(isMilestoneComplete(100)).toBe(true)
    expect(isMilestoneComplete(1)).toBe(true)
    expect(isMilestoneComplete(true)).toBe(true)
  })

  it('treats 0, false, and undefined as incomplete', () => {
    expect(isMilestoneComplete(0)).toBe(false)
    expect(isMilestoneComplete(false)).toBe(false)
    expect(isMilestoneComplete(undefined)).toBe(false)
  })
})
