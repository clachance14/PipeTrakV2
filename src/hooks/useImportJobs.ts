/**
 * useImportJobs — durable manifest for drawing-PDF imports.
 *
 * A job row records how many pages an upload SHOULD produce (total_pages) vs
 * how many the browser-driven import actually finished (pages_done). The
 * import job runs in the browser tab, so a refresh/close mid-job strands the
 * tail pages — the manifest is what makes that loss visible and resumable.
 *
 * updated_at is trigger-maintained (migration 20260609203718); pages_done is
 * monotonic server-side, and clients may only update pages_done/status.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { processDrawing } from './useProcessDrawing';
import type { Database } from '@/types/database.types';

export type ImportJob = Database['public']['Tables']['import_jobs']['Row'];

const IMPORT_JOBS_KEY = 'import-jobs';

interface CreateImportJobArgs {
  projectId: string;
  filePath: string;
  fileName: string;
  totalPages: number;
  userId: string;
}

export function useCreateImportJob() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: CreateImportJobArgs): Promise<ImportJob> => {
      const { data, error } = await supabase
        .from('import_jobs')
        .insert({
          project_id: args.projectId,
          file_path: args.filePath,
          file_name: args.fileName,
          total_pages: args.totalPages,
          created_by: args.userId,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: (job) => {
      void queryClient.invalidateQueries({ queryKey: [IMPORT_JOBS_KEY, job.project_id] });
    },
  });
}

type ImportJobPatch = Pick<
  Database['public']['Tables']['import_jobs']['Update'],
  'pages_done' | 'status'
>;

/** Raw row update shared by the mutation hook and the resume flow. */
async function updateImportJobRow(jobId: string, patch: ImportJobPatch): Promise<void> {
  const { error } = await supabase.from('import_jobs').update(patch).eq('id', jobId);
  if (error) throw new Error(error.message);
}

interface UpdateImportJobArgs {
  jobId: string;
  projectId: string;
  pagesDone?: number;
  status?: 'processing' | 'completed' | 'cancelled';
}

export function useUpdateImportJob() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ jobId, pagesDone, status }: UpdateImportJobArgs): Promise<void> => {
      const patch: ImportJobPatch = {};
      if (pagesDone !== undefined) patch.pages_done = pagesDone;
      if (status !== undefined) patch.status = status;
      await updateImportJobRow(jobId, patch);
    },
    onSuccess: (_data, args) => {
      void queryClient.invalidateQueries({ queryKey: [IMPORT_JOBS_KEY, args.projectId] });
    },
  });
}

export interface ResumeSummary {
  /** Pages re-dispatched this resume (missing + previously errored). */
  attempted: number;
  succeeded: number;
  failed: number;
}

/** Max concurrent page re-dispatches during a resume (gentler than the
 *  initial import's 10 — resumes often follow rate-limit trouble). */
const RESUME_CONCURRENCY = 5;

/**
 * Resume a stranded import job: diff the job's expected pages against the
 * drawings actually produced for its file, then re-dispatch ONLY the pages
 * that are missing (never attempted) or stuck in 'error'. Marks the job
 * completed when every expected page has a non-error drawing afterward.
 */
export function useResumeImportJob() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (job: ImportJob): Promise<ResumeSummary> => {
      const { data: rows, error } = await supabase
        .from('drawings')
        .select('id, source_page, processing_status')
        .eq('project_id', job.project_id)
        .eq('file_path', job.file_path);
      if (error) throw new Error(error.message);

      const attempted = new Set<number>();
      const errored = new Set<number>();
      for (const row of rows ?? []) {
        if (row.source_page == null) continue;
        attempted.add(row.source_page);
        if (row.processing_status === 'error') errored.add(row.source_page);
      }

      const targets: number[] = [];
      for (let page = 1; page <= job.total_pages; page++) {
        if (!attempted.has(page) || errored.has(page)) targets.push(page);
      }

      let succeeded = 0;
      let failed = 0;

      // Process with bounded concurrency, same pattern as the upload tab
      const executing = new Set<Promise<void>>();
      for (const page of targets) {
        const p = processDrawing({
          projectId: job.project_id,
          filePath: job.file_path,
          pageNumber: page,
          totalPages: job.total_pages,
        })
          .then((res) => {
            if (res.success) succeeded++;
            else failed++;
          })
          .catch(() => {
            failed++;
          })
          .then(() => {
            executing.delete(p);
          });
        executing.add(p);
        if (executing.size >= RESUME_CONCURRENCY) {
          await Promise.race(executing);
        }
      }
      await Promise.all(executing);

      // Failed pages remain resumable: report them as not-done so the banner
      // copy and a follow-up Resume both stay truthful.
      const allDone = failed === 0;
      const patch: ImportJobPatch = {
        pages_done: job.total_pages - failed,
      };
      if (allDone) patch.status = 'completed';
      try {
        await updateImportJobRow(job.id, patch);
      } catch (updateError) {
        console.warn('[import-jobs] failed to update manifest after resume:', updateError);
      }

      return { attempted: targets.length, succeeded, failed };
    },
    onSuccess: (_summary, job) => {
      void queryClient.invalidateQueries({ queryKey: [IMPORT_JOBS_KEY, job.project_id] });
      void queryClient.invalidateQueries({ queryKey: ['projects', job.project_id, 'drawings'] });
      void queryClient.invalidateQueries({ queryKey: ['components'] });
    },
  });
}

/**
 * Jobs still marked 'processing' for this project. A job whose tab died stays
 * 'processing' forever with pages_done < total_pages — that's the incomplete
 * signal. Callers decide staleness via updated_at (an actively-running job
 * updates it on every page); the refetch interval keeps stranded jobs
 * surfacing without a manual reload.
 */
export function useIncompleteImportJobs(projectId: string) {
  return useQuery<ImportJob[], Error>({
    queryKey: [IMPORT_JOBS_KEY, projectId],
    enabled: !!projectId,
    refetchInterval: 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('import_jobs')
        .select('*')
        .eq('project_id', projectId)
        .eq('status', 'processing')
        .order('created_at', { ascending: false });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
}
