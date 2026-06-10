/**
 * Schedules the conditional spool extraction call (Call 3 — Flash) so it can
 * overlap the BOM call. The title block (Call 1) already knows has_spools, so
 * extraction starts as soon as the title block lands instead of waiting for
 * the BOM (Call 2) to finish. When the only spool evidence is in BOM item
 * descriptions, extraction still runs sequentially after the BOM, as before.
 */

export interface SpoolExtraction {
  data: string[];
  inputTokens: number;
  outputTokens: number;
}

export type SpoolOutcome =
  | { status: 'fulfilled'; value: SpoolExtraction }
  | { status: 'rejected'; reason: unknown };

export function createSpoolScheduler(extract: () => Promise<SpoolExtraction>) {
  // Settled wrapper: an early-started extraction that fails must not become an
  // unhandled rejection while the pipeline is still busy with the BOM.
  let pending: Promise<SpoolOutcome> | null = null;

  const start = () => {
    pending ??= extract().then(
      (value): SpoolOutcome => ({ status: 'fulfilled', value }),
      (reason): SpoolOutcome => ({ status: 'rejected', reason }),
    );
  };

  return {
    /** Start extraction now if the title block already reports spools. */
    startEarly(titleBlock: { has_spools: boolean } | null): void {
      if (titleBlock?.has_spools === true) start();
    },

    /**
     * Await the extraction outcome. Starts it late when the spool trigger
     * only appears in BOM descriptions; returns null when no trigger fired.
     */
    finish(
      bomItems: ReadonlyArray<{ description: string | null }>,
    ): Promise<SpoolOutcome> | null {
      if (!pending && bomItems.some((item) => /\bspool\b/i.test(item.description ?? ''))) {
        start();
      }
      return pending;
    },
  };
}
