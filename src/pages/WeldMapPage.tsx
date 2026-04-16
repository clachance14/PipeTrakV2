/**
 * WeldMapPage (Feature 035)
 * Drawing-centric weld summary table — landing page for the "Mapping" sidebar link.
 * Route: /weld-map
 */

import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Layout } from '@/components/Layout'
import { Button } from '@/components/ui/button'
import { useDrawingsWithProgress } from '@/hooks/useDrawingsWithProgress'
import { useFieldWelds } from '@/hooks/useFieldWelds'
import { useProject } from '@/contexts/ProjectContext'
import { useProjects } from '@/hooks/useProjects'
import { ArrowUpDown } from 'lucide-react'
import { cn } from '@/lib/utils'

type SortColumn = 'drawing' | 'total' | 'weldsComplete' | 'ndeComplete' | 'repairs' | 'rejected'
type SortDir = 'asc' | 'desc'

interface DrawingWeldStats {
  total: number
  weldsComplete: number
  ndeRequired: number
  ndeComplete: number
  repairs: number
  rejected: number
}

function MiniBar({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = max === 0 ? 0 : Math.round((value / max) * 100)
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm tabular-nums w-16 shrink-0">
        {value}/{max}
      </span>
      <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden min-w-[48px]">
        <div
          className={cn('h-full rounded-full transition-all', color)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

function Badge({ count, color }: { count: number; color: string }) {
  if (count === 0) return <span className="text-sm tabular-nums text-slate-500">0</span>
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center rounded-full px-2 py-0.5 text-xs font-semibold text-white',
        color,
      )}
    >
      {count}
    </span>
  )
}

export function WeldMapPage() {
  const { selectedProjectId } = useProject()
  const projectId = selectedProjectId ?? ''

  const { data: projects } = useProjects()
  const currentProject = projects?.find((p) => p.id === selectedProjectId)

  const { data: drawings = [], isLoading: drawingsLoading } = useDrawingsWithProgress(projectId)
  const { data: fieldWelds = [], isLoading: weldsLoading } = useFieldWelds({
    projectId,
    enabled: !!projectId,
  })

  const [sortCol, setSortCol] = useState<SortColumn>('drawing')
  const [sortDir, setSortDir] = useState<SortDir>('asc')

  const handleSort = (col: SortColumn) => {
    if (col === sortCol) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortCol(col)
      setSortDir('asc')
    }
  }

  const drawingWeldStats = useMemo(() => {
    const stats = new Map<string, DrawingWeldStats>()

    for (const weld of fieldWelds) {
      const drawingId = weld.drawing.id
      const s = stats.get(drawingId) ?? {
        total: 0,
        weldsComplete: 0,
        ndeRequired: 0,
        ndeComplete: 0,
        repairs: 0,
        rejected: 0,
      }

      s.total++

      const milestones = weld.component?.current_milestones ?? {}
      const weldComplete =
        (milestones['Weld Complete'] as number | boolean | undefined) ??
        (milestones['Weld Made'] as number | boolean | undefined)
      if (weldComplete === 100 || weldComplete === true) s.weldsComplete++

      if (weld.nde_required) {
        s.ndeRequired++
        if (weld.nde_result != null) s.ndeComplete++
      }

      if (weld.is_repair) s.repairs++
      if (weld.status === 'rejected') s.rejected++

      stats.set(drawingId, s)
    }
    return stats
  }, [fieldWelds])

  const sortedDrawings = useMemo(() => {
    const rows = drawings.map((d) => ({
      drawing: d,
      stats: drawingWeldStats.get(d.id) ?? {
        total: 0,
        weldsComplete: 0,
        ndeRequired: 0,
        ndeComplete: 0,
        repairs: 0,
        rejected: 0,
      },
    }))

    return rows.sort((a, b) => {
      let cmp = 0
      switch (sortCol) {
        case 'drawing':
          cmp = a.drawing.drawing_no_norm.localeCompare(b.drawing.drawing_no_norm, undefined, {
            numeric: true,
          })
          break
        case 'total':
          cmp = a.stats.total - b.stats.total
          break
        case 'weldsComplete':
          cmp = a.stats.weldsComplete - b.stats.weldsComplete
          break
        case 'ndeComplete':
          cmp = a.stats.ndeComplete - b.stats.ndeComplete
          break
        case 'repairs':
          cmp = a.stats.repairs - b.stats.repairs
          break
        case 'rejected':
          cmp = a.stats.rejected - b.stats.rejected
          break
      }
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [drawings, drawingWeldStats, sortCol, sortDir])

  const isLoading = drawingsLoading || weldsLoading

  if (isLoading) {
    return (
      <Layout>
        <div className="mx-auto max-w-[1920px] px-4 py-8 sm:px-6 lg:px-8">
          <div className="mb-6">
            <h1 className="text-3xl font-bold text-slate-900">Weld Map</h1>
            <p className="mt-2 text-sm text-slate-600">
              Drawing-level weld summary
            </p>
          </div>
          <div className="flex h-64 items-center justify-center rounded-lg border border-slate-200 bg-slate-50">
            <div className="text-center">
              <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-slate-300 border-t-blue-600" />
              <p className="mt-4 text-sm text-slate-600">Loading...</p>
            </div>
          </div>
        </div>
      </Layout>
    )
  }

  if (drawings.length === 0) {
    return (
      <Layout>
        <div className="mx-auto max-w-[1920px] px-4 py-8 sm:px-6 lg:px-8">
          <div className="mb-6">
            <h1 className="text-3xl font-bold text-slate-900">Weld Map</h1>
            <p className="mt-2 text-sm text-slate-600">
              Drawing-level weld summary{currentProject ? ` for ${currentProject.name}` : ''}
            </p>
          </div>
          <div className="flex h-[60vh] items-center justify-center rounded-lg border border-slate-200 bg-slate-50">
            <div className="text-center max-w-md">
              <h2 className="text-lg font-semibold text-slate-900">No drawings imported yet</h2>
              <p className="mt-2 text-sm text-slate-600">
                Import drawings to start mapping.
              </p>
              <Button asChild className="mt-6 bg-blue-600 hover:bg-blue-700 text-white">
                <Link to="/imports">Go to Imports</Link>
              </Button>
            </div>
          </div>
        </div>
      </Layout>
    )
  }

  const SortHeader = ({
    col,
    label,
    className,
  }: {
    col: SortColumn
    label: string
    className?: string
  }) => (
    <th
      className={cn(
        'px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 cursor-pointer select-none whitespace-nowrap hover:text-slate-700',
        className,
      )}
      onClick={() => handleSort(col)}
    >
      <span className="inline-flex items-center gap-1">
        {label}
        <ArrowUpDown className="h-3 w-3 opacity-50" />
      </span>
    </th>
  )

  return (
    <Layout>
      <div className="mx-auto max-w-[1920px] px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-slate-900">Weld Map</h1>
          <p className="mt-2 text-sm text-slate-600">
            Drawing-level weld summary{currentProject ? ` for ${currentProject.name}` : ''}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead className="bg-slate-50 sticky top-0 z-10">
                <tr className="divide-x divide-slate-100">
                  <SortHeader col="drawing" label="Drawing" />
                  <SortHeader col="total" label="Total Welds" className="text-right" />
                  <SortHeader col="weldsComplete" label="Welds Complete" />
                  <SortHeader col="ndeComplete" label="NDE Complete" />
                  <SortHeader col="repairs" label="Repairs" className="hidden lg:table-cell" />
                  <SortHeader col="rejected" label="Rejected" className="hidden lg:table-cell" />
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedDrawings.map(({ drawing, stats }) => {
                  const viewerPath = `/projects/${drawing.project_id}/drawings/${drawing.id}/viewer?mode=map`
                  return (
                    <tr key={drawing.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3">
                        <Link
                          to={viewerPath}
                          className="text-sm font-medium text-blue-600 hover:text-blue-800 hover:underline"
                        >
                          {drawing.drawing_no_raw}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="text-sm tabular-nums text-slate-700">{stats.total}</span>
                      </td>
                      <td className="px-4 py-3 min-w-[160px]">
                        <MiniBar
                          value={stats.weldsComplete}
                          max={stats.total}
                          color="bg-green-500"
                        />
                      </td>
                      <td className="px-4 py-3 min-w-[160px]">
                        {stats.ndeRequired > 0 ? (
                          <MiniBar
                            value={stats.ndeComplete}
                            max={stats.ndeRequired}
                            color="bg-blue-500"
                          />
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 hidden lg:table-cell">
                        <Badge count={stats.repairs} color="bg-amber-500" />
                      </td>
                      <td className="px-4 py-3 hidden lg:table-cell">
                        <Badge count={stats.rejected} color="bg-red-500" />
                      </td>
                      <td className="px-4 py-3">
                        <Button asChild variant="outline" size="sm">
                          <Link to={viewerPath}>
                            {stats.total === 0 ? 'Start Mapping →' : 'Map Welds →'}
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Layout>
  )
}
