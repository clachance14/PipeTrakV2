/**
 * ResequenceButton (Feature 035 - Weld Map Hexagons, Task 5.3)
 *
 * Triggers weld sequence renumbering via a confirm dialog.
 * Disabled (with tooltip) when weld numbering is locked on the project.
 */

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useProjectLockState } from '@/hooks/useProjectLockState'
import { useRecomputeWeldSequences } from '@/hooks/useRecomputeWeldSequences'

interface ResequenceButtonProps {
  projectId: string
}

export function ResequenceButton({ projectId }: ResequenceButtonProps) {
  const [dialogOpen, setDialogOpen] = useState(false)
  const { data } = useProjectLockState(projectId)
  const { mutate, isPending } = useRecomputeWeldSequences()

  const isLocked = data?.locked ?? false
  const lockedDate = data?.lockedAt?.toLocaleDateString() ?? ''

  const handleConfirm = () => {
    mutate({ projectId })
    setDialogOpen(false)
  }

  const button = (
    <Button
      disabled={isLocked || isPending}
      onClick={() => {
        if (!isLocked && !isPending) setDialogOpen(true)
      }}
    >
      {isPending ? 'Renumbering…' : 'Renumber welds'}
    </Button>
  )

  return (
    <>
      {isLocked ? (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>{button}</TooltipTrigger>
            <TooltipContent>
              {`Cannot resequence: numbering locked on ${lockedDate}`}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ) : (
        button
      )}

      <AlertDialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Renumber all welds?</AlertDialogTitle>
            <AlertDialogDescription>
              This renames every weld to W-001, W-002,{'\u00a0'}… and cannot be
              undone once numbering locks.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                handleConfirm()
              }}
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
