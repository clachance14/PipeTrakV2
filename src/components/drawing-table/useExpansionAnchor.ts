import { useRef, useLayoutEffect, type RefObject } from 'react'
import type { Virtualizer } from '@tanstack/react-virtual'
import { isElementVisible, shouldScrollToElement, scrollToElement } from '@/utils/scroll-helpers'

/** The minimal row shape the anchor needs to locate a drawing in the list */
interface AnchorRow {
  type: string
  data: { id: string }
}

/**
 * Keeps the scroll position stable when the expanded drawing changes.
 *
 * User-initiated expansion (anchor captured via the returned captureAnchor,
 * called from the toggle handler BEFORE the state update): pin the tapped
 * drawing row to the exact on-screen position it had when tapped — collapsing
 * the previously expanded drawing above must not shift it, and its components
 * expand below. Runs in useLayoutEffect (before paint) with direct scrollTop
 * writes so there is no visible jump or animation.
 *
 * Programmatic expansion (deep link via ?expanded=, no anchor captured):
 * scroll the drawing into view if it is off-screen.
 *
 * @returns captureAnchor — call with the drawing id when the user taps a row,
 *          before propagating the toggle
 */
export function useExpansionAnchor(
  containerRef: RefObject<HTMLDivElement | null>,
  expandedDrawingId: string | null,
  visibleRows: ReadonlyArray<AnchorRow>,
  virtualizer: Virtualizer<HTMLDivElement, Element>
): (drawingId: string) => void {
  const prevExpandedIdRef = useRef<string | null>(null)
  // On-screen position of the drawing row the user tapped, captured before the
  // expansion re-render so the row can be anchored in place afterwards
  const pendingAnchorRef = useRef<{ id: string; relTop: number } | null>(null)
  // Invalidates in-flight anchor correction loops when the expansion changes
  const anchorLoopGenRef = useRef(0)

  const captureAnchor = (drawingId: string) => {
    const container = containerRef.current
    const rowElement = container?.querySelector(
      `[data-drawing-id="${drawingId}"]`
    ) as HTMLElement | null

    pendingAnchorRef.current = container && rowElement
      ? {
          id: drawingId,
          relTop: rowElement.getBoundingClientRect().top - container.getBoundingClientRect().top,
        }
      : null
  }

  useLayoutEffect(() => {
    const container = containerRef.current
    if (!container) return

    const expansionChanged = expandedDrawingId !== prevExpandedIdRef.current
    prevExpandedIdRef.current = expandedDrawingId

    // A real expansion change invalidates any still-running anchor loop;
    // incidental re-runs (e.g. components arriving) must not — the loop is
    // still pinning the row through exactly those late layout shifts
    if (expansionChanged) anchorLoopGenRef.current++

    const anchor = pendingAnchorRef.current
    pendingAnchorRef.current = null

    if (!expandedDrawingId || !expansionChanged) return

    if (anchor && anchor.id === expandedDrawingId) {
      const rowIndex = visibleRows.findIndex(
        (row) => row.type === 'drawing' && row.data.id === expandedDrawingId
      )
      const newOffset = rowIndex >= 0
        ? virtualizer.getOffsetForIndex(rowIndex, 'start')?.[0]
        : undefined

      if (newOffset != null) {
        // First pass (pre-paint): land near the right offset using the
        // virtualizer's math so the row stays mounted. Estimated heights for
        // unmeasured rows make this approximate.
        const targetScrollTop = Math.max(0, newOffset - anchor.relTop)
        if (Math.abs(targetScrollTop - container.scrollTop) > 1) {
          container.scrollTop = targetScrollTop
        }

        // Correction passes: dynamic row measurement and the async component
        // fetch keep shifting offsets for several frames after expansion, so
        // re-pin the row each frame until the layout stops moving. The loop
        // is generation-guarded (not effect-cleanup-cancelled) because the
        // component fetch re-runs this effect mid-loop.
        const gen = anchorLoopGenRef.current
        let framesLeft = 30
        let stableFrames = 0
        const correct = () => {
          if (gen !== anchorLoopGenRef.current) return
          const el = container.querySelector(
            `[data-drawing-id="${anchor.id}"]`
          ) as HTMLElement | null
          if (el) {
            const delta =
              el.getBoundingClientRect().top -
              container.getBoundingClientRect().top -
              anchor.relTop
            if (Math.abs(delta) > 1) {
              stableFrames = 0
              if (container.scrollTop + delta >= 0) {
                container.scrollTop += delta
              }
            } else {
              stableFrames++
            }
          }
          framesLeft--
          if (framesLeft > 0 && stableFrames < 5) {
            requestAnimationFrame(correct)
          }
        }
        requestAnimationFrame(correct)
        return
      }
    }

    // No anchor: deep link or programmatic expansion — bring into view if needed
    const timeoutId = setTimeout(() => {
      const currentContainer = containerRef.current
      if (!currentContainer) return

      const drawingElement = currentContainer.querySelector(
        `[data-drawing-id="${expandedDrawingId}"]`
      ) as HTMLElement | null

      if (drawingElement) {
        const isVisible = isElementVisible(drawingElement, currentContainer)
        if (shouldScrollToElement(isVisible)) {
          scrollToElement(drawingElement, currentContainer)
        }
      }
    }, 50) // Short delay for DOM update

    return () => clearTimeout(timeoutId)
  }, [containerRef, expandedDrawingId, visibleRows, virtualizer])

  return captureAnchor
}
