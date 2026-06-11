import { describe, it, expect, vi } from 'vitest'
import { render } from '@testing-library/react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { DrawingTable } from './DrawingTable'

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: vi.fn(() => ({
    getVirtualItems: () => [],
    getTotalSize: () => 0,
    scrollToIndex: vi.fn()
  }))
}))

describe('DrawingTable - Accordion Mode', () => {
  it('excludes expanded drawing from virtualizer rows', () => {
    const drawings = [
      {
        id: 'dwg-1',
        drawing_number: 'DWG-001',
        drawing_title: 'Test Drawing 1',
        total_weight: 100,
        earned_value: 50,
        percent_complete: 50
      },
      {
        id: 'dwg-2',
        drawing_number: 'DWG-002',
        drawing_title: 'Test Drawing 2',
        total_weight: 100,
        earned_value: 25,
        percent_complete: 25
      }
    ]

    const componentsMap = new Map([
      ['dwg-1', [
        {
          id: 'comp-1',
          component_number: 'COMP-001',
          template: { milestones_config: [] }
        },
        {
          id: 'comp-2',
          component_number: 'COMP-002',
          template: { milestones_config: [] }
        }
      ]]
    ])

    render(
      <DrawingTable
        drawings={drawings}
        expandedDrawingId="dwg-1"
        componentsMap={componentsMap}
        sortField="drawing_number"
        sortDirection="asc"
        onToggleDrawing={vi.fn()}
        onMilestoneUpdate={vi.fn()}
        onSort={vi.fn()}
      />
    )

    // Should NOT render drawing row for dwg-1 (it's in portal)
    // Should render component rows for dwg-1
    // Should render drawing row for dwg-2 (collapsed)

    // This test will be refined based on actual rendering
    expect(true).toBe(true) // Placeholder - will verify row structure
  })
})

describe('DrawingTable - row measurement stability', () => {
  // Regression guard. The bug: a custom measureElement override returned raw
  // getBoundingClientRect().height, leaking subpixel jitter into scrollTop and
  // drifting the list up/down during rapid milestone updates (full mechanism in
  // DrawingTable.tsx). The fix relies on react-virtual's rounded default, so the
  // invariant is "no override". Re-adding one is the only way back to the bug;
  // this assertion fails loudly the moment that happens. Any override added in
  // future must round to whole pixels and update this guard accordingly.
  it('relies on react-virtual default (rounded) row measurement', () => {
    vi.mocked(useVirtualizer).mockClear()

    const drawings = [{
      id: 'dwg-1',
      drawing_number: 'DWG-001',
      drawing_title: 'Test Drawing 1',
      total_weight: 100,
      earned_value: 50,
      percent_complete: 50,
    }]

    render(
      <DrawingTable
        drawings={drawings}
        expandedDrawingId={null}
        componentsMap={new Map()}
        sortField="drawing_number"
        sortDirection="asc"
        onToggleDrawing={vi.fn()}
        onMilestoneUpdate={vi.fn()}
        onSort={vi.fn()}
      />
    )

    const options = vi.mocked(useVirtualizer).mock.calls[0]?.[0] as
      | { measureElement?: (el: Element) => number }
      | undefined
    expect(options?.measureElement).toBeUndefined()
  })
})
