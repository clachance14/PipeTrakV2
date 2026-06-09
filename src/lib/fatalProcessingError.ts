/**
 * Classifies drawing-processing errors that doom an ENTIRE import job, not just
 * one page — e.g. a retired Gemini model or a bad API key. When one of these
 * fires, every remaining page will fail identically, so the upload flow cancels
 * the job instead of burning an API call (plus retries) per page.
 *
 * Keep this list conservative: page-specific failures (truncated output, empty
 * response, a corrupt page) must NOT match, or one bad sheet would cancel a
 * healthy job.
 */

const FATAL_PATTERNS: RegExp[] = [
  // Retired/unknown model — Gemini generateContent 404s (e.g. the 2026-06-05
  // gemini-3-pro-preview retirement). A 404 can never succeed on retry.
  /Gemini API error: HTTP 404/i,
  /no longer available/i,
  // Credential problems — every call will be rejected the same way.
  /API key not valid/i,
  /API_KEY_INVALID/i,
  /GEMINI_API_KEY environment variable is not set/i,
  /PERMISSION_DENIED/i,
];

export function isFatalProcessingError(message: string | null | undefined): boolean {
  if (!message) return false;
  return FATAL_PATTERNS.some((p) => p.test(message));
}
