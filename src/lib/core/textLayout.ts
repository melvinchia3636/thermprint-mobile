/**
 * Whether a code point renders as a full-width glyph (CJK, Hangul, emoji, …).
 * These are roughly 1em wide, so treating them as 0.6em would let lines
 * overflow the printable area.
 */
export function isWideCodePoint(cp: number): boolean {
  return (
    (cp >= 0x1100 && cp <= 0x115f) || // Hangul Jamo
    (cp >= 0x2e80 && cp <= 0xa4cf) || // CJK radicals, kana, Hanzi, Yi
    (cp >= 0xac00 && cp <= 0xd7a3) || // Hangul syllables
    (cp >= 0xf900 && cp <= 0xfaff) || // CJK compatibility ideographs
    (cp >= 0xfe10 && cp <= 0xfe19) || // vertical forms
    (cp >= 0xfe30 && cp <= 0xfe6f) || // CJK compatibility forms
    (cp >= 0xff00 && cp <= 0xff60) || // fullwidth forms
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x1f000 && cp <= 0x1faff) || // emoji
    (cp >= 0x20000 && cp <= 0x3fffd) // CJK extensions
  );
}

/**
 * Rough per-character advance widths, in em units, for DM Sans and system
 * fallback fonts. Deliberately slightly generous so measured lines stay
 * inside the printable area.
 */
export function charWidthEm(char: string): number {
  const cp = char.codePointAt(0) ?? 0;
  if (isWideCodePoint(cp)) return 1;
  if (char === " ") return 0.3;
  if (/[.,:;'!|`]/.test(char)) return 0.35;
  if (/[iljtfrI]/.test(char)) return 0.42;
  if (/[mwMW]/.test(char)) return 0.98;
  if (/[A-Z]/.test(char)) return 0.75;
  if (/[0-9]/.test(char)) return 0.62;
  if (/[a-z]/.test(char)) return 0.6;
  return 0.6;
}

/** Estimated rendered width of `text` at `fontSize`, in pixels. */
export function estimateTextWidth(text: string, fontSize: number): number {
  let width = 0;
  for (const char of text) width += charWidthEm(char) * fontSize;
  return width;
}
