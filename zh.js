'use strict';

/* Chinese, for app.js: Hanzi → pinyin letters, and how this page is tuned. */

const LANGUAGE = {
  assets: 'assets/zh',
  joiner: '',           // between paragraphs of the statement, and in place of pasted line breaks
  notes: {
    silent: '没有拼音 · No pinyin for this',
    failed: '素材加载失败 · The letters couldn’t load',
  },

  labelFont: '"Helvetica Neue", Helvetica, Arial, sans-serif',

  overlap: 1,           // seconds: the next clip starts this long before the current one ends;
                        // a clip shorter than this overlaps for its whole length
  minStep: 0,           // seconds between one clip starting and the next, at the very least
  wordPause: 0,         // seconds of quiet between words: none, the syllables run together
  wordLine: 32,         // characters per line of the typed word before it wraps
  wordLineTall: 20,     // the same on an upright screen, where long lines would make the word tiny
  wordTracking: 0.2,    // extra space after each character of the typed word, in em (20%)

  // Seconds into each clip where the mouth is most fully formed. With reduced
  // motion, cards stop on this frame once the word is said instead of looping.
  restFrames: {
    a: 0.36, b: 0.4, c: 0.27, d: 0.4, e: 0.37, f: 0.4, g: 0.43, h: 0.14, i: 0.3,
    j: 0.35, k: 0.9, l: 0.57, m: 0.54, n: 0.4, o: 0.36, p: 0.33, q: 0.64, r: 0.4,
    s: 0.5, t: 0.44, u: 0.36, v: 0.63, w: 0.53, x: 0.6, y: 0.3, z: 0.5,
  },

  // One list of cards per syllable: the letter to show, and the clip that says it.
  decompose(text) {
    return pinyinPro.pinyin(text, { type: 'array' })
      .map((syllable) => [...syllable].map(toLetter).filter(Boolean))
      .filter((letters) => letters.length);
  },

  // Hanzi are a full em wide, Latin about half, each plus the letter spacing.
  // Returns the width the text needs, in em, and how many lines it takes.
  fit(text, wordLine) {
    const gap = LANGUAGE.wordTracking;
    const width = [...text].reduce((sum, c) => sum + (c.charCodeAt(0) > 0x2e7f ? 1 : 0.56) + gap, 0);
    const line = wordLine * (1 + gap);
    return {
      perLine: Math.max(1 + gap, Math.min(width, line) * 1.04) + gap,
      lines: Math.max(1, Math.ceil(width / line)),
    };
  },
};

function toLetter(glyph) {
  const decomposed = glyph.normalize('NFD');
  const base = decomposed[0].toLowerCase();
  if (!/[a-z]/.test(base)) return null;
  // ü has no clip of its own; v is how pinyin keyboards type it
  return { glyph, clip: decomposed.includes('̈') ? 'v' : base };
}
