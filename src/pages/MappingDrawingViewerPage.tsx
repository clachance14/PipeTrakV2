// src/pages/MappingDrawingViewerPage.tsx — STUB for Task 2.0c, real impl in Task 2.4
import { useParams, Link } from 'react-router-dom';

export function MappingDrawingViewerPage() {
  const { drawingId } = useParams<{ drawingId: string }>();
  return (
    <div className="p-8">
      <Link to="/mapping" className="text-blue-600 hover:underline">← Back to Mapping</Link>
      <h1 className="text-2xl font-bold mt-4">Mapping Viewer (stub)</h1>
      <p className="mt-2 text-slate-600">Drawing ID: {drawingId}</p>
      <p className="mt-4 text-sm text-slate-500">
        Full implementation coming in Task 2.4 — tool panel + placement interactivity.
      </p>
    </div>
  );
}
