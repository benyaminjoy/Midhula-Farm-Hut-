/**
 * Unicode-safe text utilities that preserve grapheme clusters (emoji, ZWJ sequences,
 * Malayalam conjuncts/matras) and strip lone UTF-16 surrogates so encodeURIComponent
 * can never throw URIError: URI malformed.
 */

const LONE_SURROGATE_RE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

interface StringWithWellFormed {
  toWellFormed?: () => string;
}

type SegmenterCtor = new (
  locales?: string | string[],
  options?: { granularity: 'grapheme' },
) => { segment: (input: string) => Iterable<{ segment: string }> };

let cachedSegmenter: { segment: (input: string) => Iterable<{ segment: string }> } | null | undefined;

function getGraphemeSegmenter() {
  if (cachedSegmenter !== undefined) return cachedSegmenter;
  const intlAny = Intl as unknown as { Segmenter?: SegmenterCtor };
  if (typeof Intl !== 'undefined' && typeof intlAny.Segmenter === 'function') {
    try {
      cachedSegmenter = new intlAny.Segmenter(undefined, { granularity: 'grapheme' });
      return cachedSegmenter;
    } catch {
      cachedSegmenter = null;
      return null;
    }
  }
  cachedSegmenter = null;
  return null;
}

/**
 * Removes or replaces lone UTF-16 surrogates so the returned string is guaranteed
 * well-formed UTF-16 and safe for encodeURIComponent().
 */
export function stripLoneSurrogates(text: string): string {
  if (!text) return '';
  const maybeWellFormed = (text as unknown as StringWithWellFormed).toWellFormed;
  if (typeof maybeWellFormed === 'function') {
    // Replace U+FFFD replacement chars produced from malformed surrogates only if originally malformed
    const cleaned = text.replace(LONE_SURROGATE_RE, '');
    return maybeWellFormed.call(cleaned);
  }
  return text.replace(LONE_SURROGATE_RE, '');
}

/**
 * Splits a well-formed string into user-perceived grapheme clusters.
 */
export function splitGraphemes(text: string): string[] {
  const safe = stripLoneSurrogates(text);
  if (!safe) return [];
  const seg = getGraphemeSegmenter();
  if (seg) {
    const out: string[] = [];
    for (const part of seg.segment(safe)) {
      out.push(part.segment);
    }
    return out;
  }
  return Array.from(safe);
}

/**
 * Counts grapheme clusters in a string.
 */
export function countGraphemes(text: string): number {
  return splitGraphemes(text).length;
}

/**
 * Truncates text to at most `max` grapheme clusters without ever splitting a
 * surrogate pair, emoji ZWJ sequence, or combining sequence.
 */
export function truncateGraphemes(text: string, max: number): string {
  if (max <= 0 || !text) return '';
  const safe = stripLoneSurrogates(text);
  const graphemes = splitGraphemes(safe);
  if (graphemes.length <= max) return safe;
  return graphemes.slice(0, max).join('');
}

/**
 * Strips non-printable ASCII control characters (keeping \t, \n, \r) and lone surrogates.
 */
export function cleanPrintableText(raw: string): string {
  const safe = stripLoneSurrogates(raw);
  let out = '';
  for (const ch of splitGraphemes(safe)) {
    const code = ch.charCodeAt(0);
    if (ch.length === 1 && code < 32 && code !== 9 && code !== 10 && code !== 13) continue;
    if (ch.length === 1 && code === 127) continue;
    out += ch;
  }
  return out.trim();
}

/**
 * Safely URI-encodes arbitrary text after guaranteeing well-formed UTF-16.
 */
export function safeEncodeURIComponent(text: string): string {
  return encodeURIComponent(stripLoneSurrogates(text));
}
