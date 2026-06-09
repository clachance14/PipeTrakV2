/**
 * IncompleteImportBanner
 * Surfaces drawing imports whose browser tab died mid-job: the import_jobs
 * manifest row is still 'processing' but hasn't updated recently. Offers
 * Resume (re-dispatches only missing/errored pages) and Dismiss.
 */

import { AlertTriangle, Loader2, RotateCcw, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  useIncompleteImportJobs,
  useResumeImportJob,
  useUpdateImportJob,
  type ImportJob,
} from '@/hooks/useImportJobs';
import { Button } from '@/components/ui/button';

/** A live import bumps updated_at on every page (~15-40s); anything quieter
 *  than this is stranded, not running. */
const STALE_AFTER_MS = 3 * 60 * 1000;

interface Props {
  projectId: string;
}

export function IncompleteImportBanner({ projectId }: Props) {
  const { data: jobs = [] } = useIncompleteImportJobs(projectId);
  const resume = useResumeImportJob();
  const updateJob = useUpdateImportJob();

  const staleJobs = jobs.filter(
    (j) => Date.now() - new Date(j.updated_at).getTime() > STALE_AFTER_MS,
  );

  if (staleJobs.length === 0) return null;

  const handleResume = (job: ImportJob) => {
    resume.mutate(job, {
      onSuccess: (summary) => {
        if (summary.failed > 0) {
          toast.warning(`${job.file_name}: resumed with errors`, {
            description: `${summary.succeeded} of ${summary.attempted} pages succeeded — ${summary.failed} failed and can be resumed again.`,
          });
        } else if (summary.attempted === 0) {
          toast.success(`${job.file_name}: nothing missing`, {
            description: 'All pages were already processed — marked complete.',
          });
        } else {
          toast.success(`${job.file_name}: import completed`, {
            description: `${summary.succeeded} remaining page${summary.succeeded !== 1 ? 's' : ''} processed.`,
          });
        }
      },
      onError: (err) => {
        toast.error(`Failed to resume ${job.file_name}`, {
          description: err instanceof Error ? err.message : 'Unknown error',
        });
      },
    });
  };

  const handleDismiss = (job: ImportJob) => {
    updateJob.mutate({ jobId: job.id, status: 'cancelled', projectId });
  };

  return (
    <div className="mb-4 space-y-2" data-testid="incomplete-import-banner">
      {staleJobs.map((job) => (
        <div
          key={job.id}
          className="flex flex-col gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center"
        >
          <AlertTriangle className="h-5 w-5 flex-shrink-0 text-amber-600" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-amber-900">
              Incomplete import: <span className="font-semibold">{job.file_name}</span>
            </p>
            <p className="text-sm text-amber-800">
              {job.pages_done} of {job.total_pages} pages processed — the rest were never
              attempted (the importing tab was closed or refreshed).
            </p>
          </div>
          <div className="flex flex-shrink-0 items-center gap-2">
            <Button
              variant="default"
              className="min-h-[44px]"
              disabled={resume.isPending}
              onClick={() => handleResume(job)}
            >
              {resume.isPending && resume.variables?.id === job.id ? (
                <>
                  <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                  Resuming…
                </>
              ) : (
                <>
                  <RotateCcw className="mr-1 h-4 w-4" />
                  Resume
                </>
              )}
            </Button>
            <Button
              variant="outline"
              className="min-h-[44px]"
              disabled={resume.isPending}
              aria-label={`Dismiss incomplete import ${job.file_name}`}
              onClick={() => handleDismiss(job)}
            >
              <X className="mr-1 h-4 w-4" />
              Dismiss
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
