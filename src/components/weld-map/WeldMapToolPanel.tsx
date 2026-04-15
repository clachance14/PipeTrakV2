import { useWeldMapToolStore } from '@/stores/useWeldMapToolStore';
import { HEX_SIZE } from '@/lib/weld-map/constants';
import { findNextWeldNumber } from '@/lib/weld-numbering';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface Props {
  /** Passed through for future export/resequence features (Phase 5/6). */
  _projectId: string;
  /** Existing weld_number strings in the project — parent fetches via useFieldWelds. */
  existingWeldNumbers: string[];
  /** When provided, the Export Weld Map PDF button becomes active and calls this handler. */
  onExport?: () => void;
  /** When true, the Export button shows "Exporting…" and is disabled. */
  exporting?: boolean;
}

// Re-export with the public name the parent will use so callers write
// <WeldMapToolPanel projectId="…" …> and TypeScript is happy.
type PublicProps = Omit<Props, '_projectId'> & { projectId: string };

/**
 * Floating tool panel for the Weld Map viewer.
 * Parent positions this absolutely; the panel itself renders a compact card.
 */
export function WeldMapToolPanel({ projectId: _projectId, existingWeldNumbers, onExport, exporting = false }: PublicProps) {
  const { isActive, hexSize, activate, deactivate, setHexSize } = useWeldMapToolStore();

  const nextWeldNumber = findNextWeldNumber(existingWeldNumbers);

  return (
    <TooltipProvider>
      <Card className="w-64 shadow-lg">
        <CardContent className="flex flex-col gap-3 p-4">
          {/* Placement toggle */}
          <Button
            variant={isActive ? 'default' : 'outline'}
            className="w-full min-h-[44px] text-left justify-start"
            onClick={isActive ? deactivate : activate}
          >
            {isActive ? 'Placing (click PDF to add weld)' : 'Enable Placement'}
          </Button>

          {/* Next weld number */}
          <div className="flex items-center justify-between text-sm text-gray-600">
            <span>Next weld</span>
            <span className="font-mono font-semibold text-gray-900">{nextWeldNumber}</span>
          </div>

          {/* Hex size slider */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-sm text-gray-600">
              <label id="hex-size-label">Hex size</label>
              <span className="font-mono text-gray-900">{hexSize}px</span>
            </div>
            <Slider
              aria-labelledby="hex-size-label"
              min={HEX_SIZE.min}
              max={HEX_SIZE.max}
              step={1}
              value={[hexSize]}
              onValueChange={([v]) => {
                if (v !== undefined) setHexSize(v);
              }}
            />
          </div>

          {/* Export + future actions */}
          <div className="flex flex-col gap-2 pt-1 border-t border-gray-100">
            {onExport ? (
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={onExport}
                disabled={exporting}
              >
                {exporting ? 'Exporting…' : 'Export Weld Map PDF'}
              </Button>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="w-full">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      disabled
                    >
                      Export Weld Map PDF
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent>Coming soon</TooltipContent>
              </Tooltip>
            )}

            <Tooltip>
              <TooltipTrigger asChild>
                <span className="w-full">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    disabled
                  >
                    Resequence by Drawing Order
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent>Coming soon</TooltipContent>
            </Tooltip>
          </div>
        </CardContent>
      </Card>
    </TooltipProvider>
  );
}
