import { useNavigate } from 'react-router-dom';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useDrawingsWithProgress } from '@/hooks/useDrawingsWithProgress';
import { useProject } from '@/contexts/ProjectContext';

export function MappingPage() {
  const navigate = useNavigate();
  const { selectedProjectId } = useProject();
  const { data: drawings = [], isLoading } = useDrawingsWithProgress(selectedProjectId ?? '');

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-2xl font-bold">Mapping</h1>

      <Tabs defaultValue="field-welds">
        <TabsList>
          <TabsTrigger value="field-welds">Field Welds</TabsTrigger>
          <TabsTrigger
            value="flange-mapping"
            disabled
            aria-disabled="true"
          >
            Flange Mapping
          </TabsTrigger>
        </TabsList>

        <TabsContent value="field-welds">
          {isLoading ? (
            <p className="text-slate-500 mt-4">Loading drawings…</p>
          ) : drawings.length === 0 ? (
            <p className="text-slate-500 mt-4">No drawings found for this project.</p>
          ) : (
            <ul className="mt-4 divide-y divide-border rounded-lg border">
              {drawings.map((drawing) => (
                <li key={drawing.id}>
                  <button
                    type="button"
                    className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-muted transition-colors min-h-[44px]"
                    onClick={() => navigate(`/mapping/drawings/${drawing.id}`)}
                  >
                    <span className="font-medium text-sm">{drawing.drawing_no_raw}</span>
                    {drawing.title && (
                      <span className="text-sm text-muted-foreground truncate">{drawing.title}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="flange-mapping">
          <p className="mt-4 text-slate-500">Coming soon</p>
        </TabsContent>
      </Tabs>
    </div>
  );
}
