import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface ShortcutRow {
  keys: string[];
  description: string;
}

interface ShortcutGroup {
  category: string;
  shortcuts: ShortcutRow[];
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    category: 'Tools',
    shortcuts: [
      { keys: ['V'], description: 'Select tool' },
      { keys: ['H'], description: 'Pan tool' },
      { keys: ['W'], description: 'Add field weld (Map Welds mode only)' },
      { keys: ['Esc'], description: 'Cancel add — return to Select' },
    ],
  },
  {
    category: 'Zoom',
    shortcuts: [
      { keys: ['+'], description: 'Zoom in' },
      { keys: ['−'], description: 'Zoom out' },
      { keys: ['0'], description: 'Reset zoom to 100%' },
    ],
  },
  {
    category: 'Edit',
    shortcuts: [
      { keys: ['Ctrl/Cmd', 'Z'], description: 'Undo (coming soon)' },
      { keys: ['Ctrl/Cmd', 'Shift', 'Z'], description: 'Redo (coming soon)' },
    ],
  },
  {
    category: 'Drawing navigation',
    shortcuts: [
      { keys: ['←'], description: 'Previous drawing (coming soon)' },
      { keys: ['→'], description: 'Next drawing (coming soon)' },
    ],
  },
  {
    category: 'Help',
    shortcuts: [{ keys: ['?'], description: 'Show this shortcuts panel' }],
  },
];

/** Renders a single keyboard shortcut row with styled <kbd> elements. */
function ShortcutRow({ keys, description }: ShortcutRow) {
  return (
    <div className="flex items-center justify-between gap-4 py-1.5">
      {/* Key column */}
      <div className="flex items-center gap-1 flex-shrink-0">
        {keys.map((k, i) => (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && <span className="text-slate-400 text-xs">+</span>}
            <kbd className="inline-flex items-center justify-center rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-700 leading-none min-w-[1.5rem]">
              {k}
            </kbd>
          </span>
        ))}
      </div>
      {/* Description column */}
      <span className="text-sm text-slate-600 text-right flex-1">{description}</span>
    </div>
  );
}

/**
 * Modal dialog showing all keyboard shortcuts available in the weld-map drawing viewer.
 * Opened via the "?" shortcut or the help button in WeldMapModeBar.
 */
export function WeldMapShortcutsDialog({ open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Keyboard Shortcuts</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.category}>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-1">
                {group.category}
              </h3>
              <div className="divide-y divide-slate-100">
                {group.shortcuts.map((shortcut, i) => (
                  <ShortcutRow key={i} {...shortcut} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
