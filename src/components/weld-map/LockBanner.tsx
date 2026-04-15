/**
 * LockBanner (Feature 035 - Weld Map Hexagons, Task 5.3)
 *
 * Displays an amber warning banner when weld numbering is locked on a project.
 * Renders nothing when unlocked or while the lock state is loading.
 */

import { Lock } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useProjectLockState } from '@/hooks/useProjectLockState'

interface LockBannerProps {
  projectId: string
}

export function LockBanner({ projectId }: LockBannerProps) {
  const { data } = useProjectLockState(projectId)

  if (!data?.locked) return null

  return (
    <Alert
      variant="default"
      className="border-amber-300 bg-amber-50 text-amber-900"
    >
      <Lock className="h-4 w-4" />
      <AlertDescription>
        Weld numbering locked on {data.lockedAt?.toLocaleDateString()}
        {data.lockedBy ? ` by ${data.lockedBy}` : ''}. New welds append;
        existing numbers are read-only.
      </AlertDescription>
    </Alert>
  )
}
