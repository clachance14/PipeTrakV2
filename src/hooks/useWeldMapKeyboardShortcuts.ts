import { useEffect } from 'react';
import { toast } from 'sonner';
import { useWeldMapToolStore } from '@/stores/useWeldMapToolStore';

export interface WeldMapShortcutsParams {
  mapWeldsMode: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onShowHelp: () => void;
  /** Navigate to the previous drawing in sorted order. No-op when already at the first. */
  onPrevDrawing?: () => void;
  /** Navigate to the next drawing in sorted order. No-op when already at the last. */
  onNextDrawing?: () => void;
}

/** Returns true if the event originated from an editable element (input, textarea, select, or contenteditable). */
function isEditableTarget(e: KeyboardEvent): boolean {
  const target = e.target;
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (target.isContentEditable) return true;
  return false;
}

/**
 * Attaches global keyboard shortcuts for the weld-map drawing viewer.
 * Only active while the component that calls this hook is mounted.
 * Shortcuts do NOT fire when the user is editing in an input/textarea/select/contenteditable.
 */
export function useWeldMapKeyboardShortcuts(params: WeldMapShortcutsParams): void {
  const { mapWeldsMode, onZoomIn, onZoomOut, onZoomReset, onShowHelp, onPrevDrawing, onNextDrawing } = params;

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent): void {
      // Skip when focus is inside an editable element
      if (isEditableTarget(e)) return;

      const { ctrlKey, metaKey, shiftKey, key } = e;
      const isCtrlOrCmd = ctrlKey || metaKey;

      // Ctrl+Z / Cmd+Z — undo stub (Phase E)
      if (isCtrlOrCmd && key.toLowerCase() === 'z' && !shiftKey) {
        e.preventDefault();
        toast.info('Undo coming soon');
        return;
      }

      // Ctrl+Shift+Z / Cmd+Shift+Z — redo stub (Phase E)
      if (isCtrlOrCmd && key.toLowerCase() === 'z' && shiftKey) {
        e.preventDefault();
        toast.info('Redo coming soon');
        return;
      }

      // For the remaining shortcuts, ignore when any modifier key is held
      if (isCtrlOrCmd) return;

      const { tool, setTool } = useWeldMapToolStore.getState();

      switch (key) {
        case 'v':
        case 'V':
          e.preventDefault();
          setTool('select');
          break;

        case 'h':
        case 'H':
          setTool('pan');
          break;

        case 'w':
        case 'W':
          if (mapWeldsMode) {
            setTool('add-field-weld');
          }
          break;

        case 'Escape':
          if (tool === 'add-field-weld') {
            setTool('select');
          }
          break;

        case '+':
        case '=':
          onZoomIn();
          break;

        case '-':
        case '_':
          onZoomOut();
          break;

        case '0':
          onZoomReset();
          break;

        case '?':
          onShowHelp();
          break;

        // Drawing navigation
        // Note: if the user is mid-drag in WeldPlacementLayer these will still fire;
        // that's an acceptable known limitation (releasing the drag navigates away).
        case 'ArrowLeft':
          e.preventDefault();
          onPrevDrawing?.();
          break;

        case 'ArrowRight':
          e.preventDefault();
          onNextDrawing?.();
          break;

        default:
          break;
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mapWeldsMode, onZoomIn, onZoomOut, onZoomReset, onShowHelp, onPrevDrawing, onNextDrawing]);
}
