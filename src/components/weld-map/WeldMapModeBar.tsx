import { MousePointer2, Hand, Hexagon, HelpCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useWeldMapToolStore, type WeldMapTool } from '@/stores/useWeldMapToolStore';

interface WeldMapModeBarProps {
  /** Number of placements on the active drawing (shown as badge on Add Field Weld button). */
  placementCount: number;
  /** Called when the help button is clicked (wires to shortcuts modal in B.2). */
  onHelp?: () => void;
}

interface ModeButtonDef {
  tool: WeldMapTool;
  label: string;
  shortcut: string;
  icon: React.ReactNode;
}

const MODES: ModeButtonDef[] = [
  {
    tool: 'select',
    label: 'Select',
    shortcut: 'V',
    icon: <MousePointer2 className="h-4 w-4" />,
  },
  {
    tool: 'pan',
    label: 'Pan',
    shortcut: 'H',
    icon: <Hand className="h-4 w-4" />,
  },
  {
    tool: 'add-field-weld',
    label: 'Add Field Weld',
    shortcut: 'W',
    icon: <Hexagon className="h-4 w-4" />,
  },
];

/**
 * Horizontal toolbar rendered above the PDF canvas in Map Welds mode.
 * Provides Select / Pan / Add Field Weld tool buttons plus a help shortcut button.
 */
export function WeldMapModeBar({ placementCount, onHelp }: WeldMapModeBarProps) {
  const { tool, setTool } = useWeldMapToolStore();

  return (
    <div
      className="flex items-center justify-between px-3 py-1 bg-white border-b border-slate-200 shadow-sm min-h-[44px]"
      data-testid="weld-map-mode-bar"
    >
      {/* Left: mode buttons */}
      <div className="flex items-center gap-1">
        {MODES.map((mode, idx) => {
          const isActive = tool === mode.tool;

          // Visual separator before "Add Field Weld"
          const showSeparator = idx === 2;

          return (
            <div key={mode.tool} className="flex items-center gap-1">
              {showSeparator && (
                <div className="h-6 w-px bg-slate-200 mx-1" aria-hidden="true" />
              )}
              <Button
                variant={isActive ? 'default' : 'ghost'}
                size="sm"
                className="min-h-[44px] flex items-center gap-1.5 px-3 relative"
                onClick={() => setTool(mode.tool)}
                aria-pressed={isActive}
                data-testid={`mode-btn-${mode.tool}`}
              >
                {mode.icon}
                <span className="text-sm">{mode.label}</span>
                <kbd className="ml-1 text-[10px] font-mono px-1 py-0.5 rounded bg-slate-100 text-slate-500 leading-none border border-slate-200">
                  {mode.shortcut}
                </kbd>
                {/* Placement count badge — only on Add Field Weld when count > 0 */}
                {mode.tool === 'add-field-weld' && placementCount > 0 && (
                  <span
                    className="absolute -top-1 -right-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-semibold text-white"
                    data-testid="placement-count-badge"
                  >
                    {placementCount}
                  </span>
                )}
              </Button>
            </div>
          );
        })}
      </div>

      {/* Right: help button */}
      <Button
        variant="ghost"
        size="icon"
        className="min-h-[44px] min-w-[44px]"
        onClick={onHelp}
        aria-label="Keyboard shortcuts"
        data-testid="mode-bar-help-btn"
      >
        <HelpCircle className="h-4 w-4" />
      </Button>
    </div>
  );
}
