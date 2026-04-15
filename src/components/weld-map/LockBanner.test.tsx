/**
 * LockBanner tests (Feature 035 - Weld Map Hexagons, Task 5.3)
 * TDD: tests written before implementation.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LockBanner } from './LockBanner'

vi.mock('@/hooks/useProjectLockState')
import { useProjectLockState } from '@/hooks/useProjectLockState'

const mockUseProjectLockState = vi.mocked(useProjectLockState)

describe('LockBanner', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders nothing when locked=false', () => {
    mockUseProjectLockState.mockReturnValue({
      data: { locked: false, lockedAt: null, lockedBy: null },
    } as ReturnType<typeof useProjectLockState>)

    const { container } = render(<LockBanner projectId="proj-1" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('renders nothing when data is undefined (loading state)', () => {
    mockUseProjectLockState.mockReturnValue({
      data: undefined,
    } as ReturnType<typeof useProjectLockState>)

    const { container } = render(<LockBanner projectId="proj-1" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('renders banner with date and user when locked=true with full data', () => {
    const lockedAt = new Date('2026-03-15T10:00:00Z')
    mockUseProjectLockState.mockReturnValue({
      data: { locked: true, lockedAt, lockedBy: 'Alice Smith' },
    } as ReturnType<typeof useProjectLockState>)

    render(<LockBanner projectId="proj-1" />)

    const banner = screen.getByRole('alert')
    expect(banner).toBeInTheDocument()
    expect(banner.textContent).toContain(lockedAt.toLocaleDateString())
    expect(banner.textContent).toContain('Alice Smith')
    expect(banner.textContent).toContain('by Alice Smith')
    expect(banner.textContent).toContain('New welds append')
  })

  it('renders banner with date but without "by" clause when lockedBy=null', () => {
    const lockedAt = new Date('2026-03-15T10:00:00Z')
    mockUseProjectLockState.mockReturnValue({
      data: { locked: true, lockedAt, lockedBy: null },
    } as ReturnType<typeof useProjectLockState>)

    render(<LockBanner projectId="proj-1" />)

    const banner = screen.getByRole('alert')
    expect(banner).toBeInTheDocument()
    expect(banner.textContent).toContain(lockedAt.toLocaleDateString())
    expect(banner.textContent).not.toContain('by ')
    expect(banner.textContent).toContain('New welds append')
  })
})
