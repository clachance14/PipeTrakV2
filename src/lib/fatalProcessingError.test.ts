import { describe, it, expect } from 'vitest';
import { isFatalProcessingError } from './fatalProcessingError';

describe('isFatalProcessingError', () => {
  it('flags a retired Gemini model (the 2026-06-05 gemini-3-pro-preview retirement)', () => {
    const msg =
      'BOM extraction failed: Gemini API error: HTTP 404 - { "error": { "code": 404, "message": "This model models/gemini-3-pro-preview is no longer available. Please update your code to use a newer model for the latest features and improvements.", "status": "NOT_FOUND" } }';
    expect(isFatalProcessingError(msg)).toBe(true);
  });

  it('flags any Gemini HTTP 404 (wrong model path can never succeed)', () => {
    expect(isFatalProcessingError('Gemini API error: HTTP 404 - not found')).toBe(true);
  });

  it('flags invalid API key', () => {
    expect(isFatalProcessingError('Gemini API error: HTTP 400 - API key not valid. Please pass a valid API key.')).toBe(true);
    expect(isFatalProcessingError('Gemini API error: HTTP 400 - API_KEY_INVALID')).toBe(true);
  });

  it('flags missing API key configuration', () => {
    expect(isFatalProcessingError('GEMINI_API_KEY environment variable is not set')).toBe(true);
  });

  it('flags permission denial', () => {
    expect(isFatalProcessingError('Gemini API error: HTTP 403 - PERMISSION_DENIED')).toBe(true);
  });

  it('does NOT flag transient rate limits or overload', () => {
    expect(isFatalProcessingError('Gemini API HTTP 429: RESOURCE_EXHAUSTED')).toBe(false);
    expect(isFatalProcessingError('Gemini API error: HTTP 503 - The model is overloaded')).toBe(false);
  });

  it('does NOT flag page-specific extraction failures', () => {
    expect(isFatalProcessingError('Gemini returned empty response: no candidates or parts')).toBe(false);
    expect(isFatalProcessingError('Gemini returned non-JSON text (1200 chars, finishReason=MAX_TOKENS): ...')).toBe(false);
    expect(isFatalProcessingError('Failed to download PDF from storage')).toBe(false);
  });

  it('handles null/undefined/empty', () => {
    expect(isFatalProcessingError(undefined)).toBe(false);
    expect(isFatalProcessingError(null)).toBe(false);
    expect(isFatalProcessingError('')).toBe(false);
  });
});
