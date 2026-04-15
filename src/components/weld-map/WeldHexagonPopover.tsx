/**
 * WeldHexagonPopover
 *
 * Wraps EditWeldDialogBody inside a Radix Popover anchored to a trigger child
 * (typically a weld hexagon in the SVG layer). Supports both uncontrolled and
 * controlled open state.
 *
 * SVG-integration note (Task 3.3): PopoverTrigger with asChild passes Radix
 * event handlers to the child. When the child is an SVG <g> element, ARIA
 * attributes and click handlers are forwarded to the SVG node — this works,
 * but anchor-positioning quirks may arise. Task 3.3 handles that integration;
 * HTML trigger elements (e.g. <button>) work without issue.
 */

import { useState } from 'react'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { EditWeldDialogBody } from '@/components/field-welds/EditWeldDialogBody'
import type { EnrichedFieldWeld } from '@/hooks/useFieldWelds'

export interface WeldHexagonPopoverProps {
  weld: EnrichedFieldWeld
  projectId: string
  /** The hexagon trigger. PopoverTrigger wraps it with asChild. */
  children: React.ReactNode
  /** Controlled open state. Omit for uncontrolled behaviour. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onRepairWeldNeeded?: () => void
  onWeldRetired?: () => void
}

export function WeldHexagonPopover({
  weld,
  projectId,
  children,
  open: controlledOpen,
  onOpenChange,
  onRepairWeldNeeded,
  onWeldRetired,
}: WeldHexagonPopoverProps) {
  const [internalOpen, setInternalOpen] = useState(false)

  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : internalOpen

  function handleOpenChange(next: boolean) {
    if (!isControlled) setInternalOpen(next)
    onOpenChange?.(next)
  }

  function handleClose() {
    handleOpenChange(false)
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-[550px] max-h-[90vh] overflow-y-auto p-0">
        <EditWeldDialogBody
          weld={weld}
          projectId={projectId}
          open={open}
          onClose={handleClose}
          onRepairWeldNeeded={onRepairWeldNeeded}
          onWeldRetired={onWeldRetired}
        />
      </PopoverContent>
    </Popover>
  )
}
