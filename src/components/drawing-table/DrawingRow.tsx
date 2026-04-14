import { ChevronRight, Pencil, FileText } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import type { DrawingRow as DrawingRowType } from '@/types/drawing-table.types'

export interface DrawingRowProps {
  drawing: DrawingRowType
  isExpanded: boolean
  onToggle: () => void
  style?: React.CSSProperties
  /** Selection mode active */
  selectionMode?: boolean
  /** Whether this drawing is selected */
  isSelected?: boolean
  /** Callback when selection checkbox clicked */
  onSelect?: (drawingId: string) => void
  /** Callback when pencil icon clicked for inline edit */
  onEditMetadata?: (drawing: DrawingRowType, field: 'area' | 'system' | 'package') => void
  /** Mobile viewport indicator (≤1024px) */
  isMobile?: boolean
  /** Whether this is the first row (for demo tour targeting) */
  isFirstRow?: boolean
  /** Whether the current user can add/edit components */
  canEditComponents?: boolean
  /** Called when the "+ Add Component" button is clicked */
  onAddComponent?: (drawingId: string) => void
  /** Show the Budget MH / Earned MH columns (project has a manhour budget) */
  showManhours?: boolean
}

function formatManhours(value: number): string {
  if (value === 0) return '0'
  if (value >= 1000) return value.toFixed(0)
  if (value >= 10) return value.toFixed(1)
  return value.toFixed(2)
}

/**
 * Drawing parent row in table
 *
 * Displays drawing number, title, progress summary, and component count.
 * Clickable to expand/collapse component rows beneath.
 * Shows chevron icon that rotates when expanded.
 */
export function DrawingRow({
  drawing,
  isExpanded,
  onToggle,
  style,
  selectionMode = false,
  isSelected = false,
  onSelect,
  onEditMetadata,
  isMobile = false,
  isFirstRow = false,
  canEditComponents,
  onAddComponent,
  showManhours = false,
}: DrawingRowProps) {
  const navigate = useNavigate()

  // When this drawing has budgeted manhours, progress = earned / budget.
  // Otherwise fall back to the component-average percent_complete.
  const hasBudget = drawing.total_budgeted_manhours > 0
  const manhourPct = hasBudget
    ? (drawing.total_earned_manhours / drawing.total_budgeted_manhours) * 100
    : 0
  const progressPct = hasBudget ? manhourPct : drawing.avg_percent_complete
  const progressSummary = `${Math.round(progressPct)}%`
  const componentCountText = drawing.total_components === 1 ? '1 item' : `${drawing.total_components} items`

  // Mobile: single-line summary "DRAIN-1 · ES-03 · A1 · S1 · TP1 · 100%"
  const mobileSummary = [
    drawing.drawing_no_norm,
    drawing.spec || '—',
    drawing.area?.name || '—',
    drawing.system?.name || '—',
    drawing.test_package?.name || '—',
    `${Math.round(progressPct)}%`
  ].join(' · ')

  // Navigate to test package detail page
  const handleTestPackageClick = (e: React.MouseEvent, packageId: string) => {
    e.stopPropagation()
    navigate(`/packages/${packageId}/components`)
  }

  return (
    <>
    <div
      data-drawing-id={drawing.id}
      data-tour={isFirstRow ? 'drawing-row' : undefined}
      style={style}
      className={`group flex items-center ${isMobile ? 'gap-2 px-2' : 'gap-4 px-5'} py-3.5 bg-white border-l-[3px] border-blue-600 hover:bg-slate-50 transition-all duration-150 shadow-sm hover:shadow-md`}
    >
      {/* Selection checkbox (shown only in selection mode) */}
      {selectionMode && onSelect && (
        <Checkbox
          checked={isSelected}
          onCheckedChange={() => onSelect(drawing.id)}
          aria-label={`Select drawing ${drawing.drawing_no_norm}`}
          onClick={(e) => e.stopPropagation()}
        />
      )}

      {/* Expand icon - Mobile: 44px tap target */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={isExpanded}
        aria-label={`${isExpanded ? 'Collapse' : 'Expand'} drawing ${drawing.drawing_no_norm}`}
        onClick={onToggle}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onToggle()
          }
        }}
        className={`cursor-pointer flex items-center justify-center ${isMobile ? 'min-h-[44px] min-w-[44px] flex-shrink-0' : ''}`}
        data-tour={isFirstRow ? 'drawing-expand' : undefined}
      >
        {drawing.total_components > 0 && (
          <ChevronRight
            className={`${isMobile ? 'h-6 w-6' : 'h-5 w-5'} text-slate-500 transition-transform duration-200 ${
              isExpanded ? 'rotate-90' : ''
            }`}
          />
        )}
        {drawing.total_components === 0 && <div className={isMobile ? 'w-6' : 'w-5'} />}
      </div>

      {isMobile ? (
        /* Mobile: Single-line summary */
        <div className="flex-1 text-xs font-semibold text-slate-900 truncate">
          {mobileSummary}
        </div>
      ) : (
        /* Desktop: Multi-column layout */
        <>
          {/* Drawing number + PDF icon */}
          <div className="min-w-[140px] flex items-center gap-1.5 text-base font-semibold text-slate-900 truncate">
            {drawing.file_path && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        navigate(`/projects/${drawing.project_id}/drawings/${drawing.id}/viewer`)
                      }}
                      className="flex-shrink-0 p-0.5 hover:bg-blue-50 rounded transition-colors"
                      aria-label="View PDF drawing"
                    >
                      <FileText className="h-4 w-4 text-blue-500" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="text-xs">
                    View PDF drawing
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            {/* Processing status dot */}
            {drawing.processing_status === 'queued' && (
              <span className="flex-shrink-0 h-2 w-2 rounded-full bg-gray-400" title="Queued" />
            )}
            {drawing.processing_status === 'processing' && (
              <span className="flex-shrink-0 h-2 w-2 rounded-full bg-blue-500 animate-pulse" title="Processing" />
            )}
            {drawing.processing_status === 'error' && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="flex-shrink-0 h-2 w-2 rounded-full bg-red-500 cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent side="top" className="text-xs max-w-xs">
                    {drawing.processing_note || 'Processing error'}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            <span className="truncate">{drawing.drawing_no_norm}</span>
            {drawing.sheet_number && drawing.file_path && (
              <span className="flex-shrink-0 text-xs font-normal text-slate-500">
                Sht {drawing.sheet_number}
              </span>
            )}
          </div>

          {/* Spec (most common from components) */}
          <div className="min-w-[80px] text-sm text-slate-600 truncate">
            {drawing.spec || '—'}
          </div>

          {/* Area (with inline edit pencil) */}
          <div className="min-w-[60px] flex items-center gap-1.5 text-sm text-slate-600 truncate ml-auto">
            <span className="truncate">{drawing.area?.name || '—'}</span>
            {onEditMetadata && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onEditMetadata(drawing, 'area')
                }}
                className="opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:bg-slate-200 rounded"
                aria-label="Edit area"
              >
                <Pencil className="h-3.5 w-3.5 text-slate-500" />
              </button>
            )}
          </div>

          {/* System (with inline edit pencil) */}
          <div className="min-w-[60px] flex items-center gap-1.5 text-sm text-slate-600 truncate">
            <span className="truncate">{drawing.system?.name || '—'}</span>
            {onEditMetadata && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onEditMetadata(drawing, 'system')
                }}
                className="opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:bg-slate-200 rounded"
                aria-label="Edit system"
              >
                <Pencil className="h-3.5 w-3.5 text-slate-500" />
              </button>
            )}
          </div>

          {/* Test Package (with inline edit pencil) */}
          <div className="min-w-[80px] flex items-center gap-1.5 text-sm text-slate-600">
            {drawing.test_package ? (
              <span
                className="text-blue-600 hover:underline cursor-pointer"
                onClick={(e) => handleTestPackageClick(e, drawing.test_package!.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    handleTestPackageClick(e as unknown as React.MouseEvent, drawing.test_package!.id)
                  }
                }}
                aria-label={`Navigate to test package ${drawing.test_package!.name}`}
              >
                {drawing.test_package.name}
              </span>
            ) : (
              <span>—</span>
            )}
            {onEditMetadata && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onEditMetadata(drawing, 'package')
                }}
                className="opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:bg-slate-200 rounded"
                aria-label="Edit test package"
              >
                <Pencil className="h-3.5 w-3.5 text-slate-500" />
              </button>
            )}
          </div>

          {/* Budget MH (desktop only, when project has a budget) */}
          {showManhours && (
            <div className="min-w-[90px] text-sm text-slate-700 text-right tabular-nums">
              {hasBudget ? formatManhours(drawing.total_budgeted_manhours) : '—'}
            </div>
          )}

          {/* Earned MH (desktop only, when project has a budget) */}
          {showManhours && (
            <div className="min-w-[90px] text-sm text-slate-700 text-right tabular-nums">
              {hasBudget ? formatManhours(drawing.total_earned_manhours) : '—'}
            </div>
          )}

          {/* Progress summary (earned/budget when manhours assigned, else avg_percent) */}
          <div className="min-w-[80px] text-sm font-semibold text-slate-800 text-right tabular-nums">
            {progressSummary}
          </div>

          {/* Component count */}
          <div className="min-w-[90px] text-xs font-medium text-slate-500 text-right uppercase tracking-wide">
            {componentCountText}
          </div>
        </>
      )}
    </div>
    {isExpanded && canEditComponents && (
      <div className="bg-white border-l-[3px] border-blue-600/30 px-5 pb-2">
        <button
          onClick={(e) => { e.stopPropagation(); onAddComponent?.(drawing.id); }}
          className="ml-8 mt-1 mb-2 text-sm text-indigo-400 border border-dashed border-indigo-400/30 rounded-md px-3 py-1.5 hover:bg-indigo-400/10 transition-colors"
        >
          + Add Component
        </button>
      </div>
    )}
    </>
  )
}
