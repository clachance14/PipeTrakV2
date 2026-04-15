/**
 * EditWeldDialog Component
 * Thin Dialog wrapper around EditWeldDialogBody.
 * All state, hooks, and form logic live in EditWeldDialogBody so the same
 * body can be reused inside a Popover (weld-map hexagon click).
 */

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { EditWeldDialogBody } from './EditWeldDialogBody'
import type { EnrichedFieldWeld } from '@/hooks/useFieldWelds'

interface EditWeldDialogProps {
  weld: EnrichedFieldWeld
  projectId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called when NDE result is set to FAIL (to open CreateRepairWeldDialog) */
  onRepairWeldNeeded?: () => void
  /** Called after weld is retired (for parent cleanup) */
  onWeldRetired?: () => void
  /** Which section to scroll to when dialog opens */
  initialSection?: 'specs' | 'nde'
}

export function EditWeldDialog({
  weld,
  projectId,
  open,
  onOpenChange,
  onRepairWeldNeeded,
  onWeldRetired,
  initialSection,
}: EditWeldDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-[550px] max-h-[90vh] overflow-y-auto"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Edit Weld</DialogTitle>
          <DialogDescription>
            {weld.welder_id
              ? `Update weld specifications, welder details, and NDE results for ${weld.identityDisplay}`
              : `Update weld specifications for ${weld.identityDisplay}`}
          </DialogDescription>
        </DialogHeader>
        <EditWeldDialogBody
          weld={weld}
          projectId={projectId}
          open={open}
          onClose={() => onOpenChange(false)}
          onRepairWeldNeeded={onRepairWeldNeeded}
          onWeldRetired={onWeldRetired}
          initialSection={initialSection}
        />
      </DialogContent>
    </Dialog>
  )
}
