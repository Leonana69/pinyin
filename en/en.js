'use strict';

/* English, for app.js: words → the sounds of the International Phonetic
   Alphabet, and how this page is tuned. Pronunciations are American, from the
   CMU Pronouncing Dictionary (tools/build-words.py); a word it doesn't have is
   put together from ones it does, or sounded out from its spelling. */

// The 41 recorded sounds: each clip's name, and the IPA its card shows.
const IPA = {
  p: 'p', b: 'b', t: 't', d: 'd', k: 'k', g: 'g', f: 'f', v: 'v', th: 'θ', dh: 'ð',
  s: 's', z: 'z', sh: 'ʃ', zh: 'ʒ', h: 'h', ch: 'tʃ', jh: 'dʒ',
  m: 'm', n: 'n', ng: 'ŋ', l: 'l', r: 'ɹ', y: 'j', w: 'w',
  iy: 'i', ih: 'ɪ', eh: 'ɛ', ae: 'æ', aa: 'ɑ', ao: 'ɔ', uh: 'ʊ', uw: 'u',  // see sit bed cat father law book food
  ah: 'ʌ', ax: 'ə', er: 'ɝ', axr: 'ɚ',                                     // cup about bird teacher
  ey: 'eɪ', ay: 'aɪ', oy: 'ɔɪ', aw: 'aʊ', ow: 'oʊ',                        // cake time boy house go
};

const LANGUAGE = {
  assets: '../assets/en',
  joiner: ' ',          // between paragraphs of the statement, and in place of pasted line breaks
  notes: {
    silent: 'No English sounds in this',
    failed: 'The sounds couldn’t load',
  },

  labelFont: 'system-ui, "Segoe UI", Roboto, sans-serif',

  overlap: 1,           // seconds: the next clip starts this long before the current one ends
  minStep: 0.3,         // seconds between one clip starting and the next, at the very least: single
                        // consonants last about half a second, and would otherwise all start at once
  wordPause: 0.4,       // seconds of quiet between one word's last sound and the next word's first
  wordLine: 48,         // characters per line of the typed words before they wrap
  wordLineTall: 22,     // the same on an upright screen, where long lines would make the words tiny
  wordTracking: 0,      // extra space after each character of the typed word, in em

  // Seconds into each clip where the mouth is most fully formed. With reduced
  // motion, cards stop on this frame once the word is said instead of looping.
  restFrames: {
    p: 0.27, b: 0.33, t: 0.23, d: 0.32, k: 0.31, g: 0.33, f: 0.3, v: 0.3, th: 0.36, dh: 0.34,
    s: 0.4, z: 0.38, sh: 0.38, zh: 0.48, h: 0.31, ch: 0.32, jh: 0.2,
    m: 0.6, n: 0.74, ng: 0.66, l: 0.56, r: 0.43, y: 0.4, w: 0.33,
    iy: 0.5, ih: 0.46, eh: 0.5, ae: 0.5, aa: 0.64, ao: 0.76, uh: 0.72, uw: 0.87,
    ah: 0.78, ax: 0.36, er: 0.8, axr: 0.83, ey: 0.5, ay: 0.64, oy: 0.3, aw: 0.3, ow: 0.3,
  },

  // One list of cards per word: the IPA to show, and the clip that says it.
  decompose(text) {
    const plain = text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[‘’]/g, "'").toLowerCase();
    return (plain.match(/[a-z]+(?:['-][a-z]+)*/g) ?? [])  // tongue-tied is one word, looked up as two
      .map((word) => word.split('-').flatMap(pronounce).map((clip) => ({ glyph: IPA[clip], clip })))
      .filter((sounds) => sounds.length);
  },

  // Letters differ in width and lines break between words, so both are measured.
  // Text too long for one line takes whichever width, from wordLine up, sets it largest.
  // Returns the width the text needs, in em, and how many lines it takes.
  fit(text, wordLine) {
    ruler.font = `700 100px ${getComputedStyle(document.documentElement).getPropertyValue('--display')}`;
    const pieces = (text || 'mouth').split(/(?<=[\s-])/);
    let best = null;
    for (const stretch of [1, 1.25, 1.5, 2, 2.5, 3]) {
      const shape = wrap(pieces, wordLine * stretch * 0.45);  // an average letter is 0.45 em
      const size = Math.min(0.8 * innerHeight / ((shape.lines - 1) * 1.2 + 1), 0.96 * innerWidth / shape.perLine);  // as in style.css
      if (!best || size > best.size) best = { ...shape, size };
      if (shape.lines === 1) break;
    }
    return best;
  },
};

const ruler = document.createElement('canvas').getContext('2d');

function wrap(pieces, limit) {
  const em = (string) => ruler.measureText(string.trimEnd()).width / 100;
  let lines = 1;
  let widest = 1;
  let line = '';
  for (const piece of pieces) {
    if (line && em(line + piece) > limit) {
      lines += 1;
      line = '';
    }
    if (!line) lines += Math.max(0, Math.ceil(em(piece) / limit) - 1);  // one very long word breaks
    line += piece;
    widest = Math.max(widest, Math.min(em(line), limit));
  }
  return { perLine: widest * 1.04 + 0.1, lines };
}

/* ── Pronunciation ───────────────────────────────────── */

const words = new Map();  // word → its sounds, one character each
let clips = [];            // the clip each of those characters stands for

// Without the dictionary, if it can't be fetched, every word is sounded out.
LANGUAGE.ready = fetch(`${LANGUAGE.assets}/words.txt`)
  .then((response) => {
    if (!response.ok) throw new Error(`${response.url}: ${response.status}`);
    return response.text();
  })
  .then((text) => {
    const [names, ...lines] = text.trimEnd().split('\n');
    clips = names.split(' ');
    for (const line of lines) {
      const space = line.indexOf(' ');
      words.set(line.slice(0, space), line.slice(space + 1));
    }
  })
  .catch((error) => console.error(error));

const CODES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

function lookUp(word) {
  const code = words.get(word);
  return code ? [...code].map((c) => clips[CODES.indexOf(c)]) : null;
}

function pronounce(word) {
  return lookUp(word) ?? withEnding(word) ?? compound(word) ?? soundOut(word);
}

const HISSING = ['s', 'z', 'sh', 'zh', 'ch', 'jh'];
const VOICELESS = ['p', 't', 'k', 'f', 'th', 's', 'sh', 'ch'];

const plural = (stem) => {
  const last = stem.at(-1);
  if (HISSING.includes(last)) return [...stem, 'ih', 'z'];
  return [...stem, VOICELESS.includes(last) ? 's' : 'z'];
};
const past = (stem) => {
  const last = stem.at(-1);
  if (last === 't' || last === 'd') return [...stem, 'ih', 'd'];
  return [...stem, VOICELESS.includes(last) ? 't' : 'd'];
};

// A known word with an ending: emojis, unfriended, texting.
function withEnding(word) {
  const endings = [
    [/'s$|s$/, plural],
    [/es$/, plural],
    [/ed$|d$/, past],
    [/ing$/, (stem) => [...stem, 'ih', 'ng']],
    [/ly$/, (stem) => [...stem, 'l', 'iy']],
    [/ness$/, (stem) => [...stem, 'n', 'ax', 's']],
  ];
  for (const [ending, add] of endings) {
    const stem = word.replace(ending, '');
    if (stem === word || stem.length < 3) continue;
    const doubled = stem.replace(/([bdgklmnprt])\1$/, '$1');  // vlogged, vlog
    const known = lookUp(stem) ?? lookUp(doubled) ?? (/ing$/.test(word) ? lookUp(`${stem}e`) : null);
    if (known) return add(known);
  }
  return null;
}

// Two known words run together: mouthfeel. The most even split wins.
function compound(word) {
  let best = null;
  for (let cut = 3; cut <= word.length - 3; cut += 1) {
    const uneven = Math.abs(word.length - cut * 2);
    if (best && uneven >= best.uneven) continue;
    const first = lookUp(word.slice(0, cut));
    const second = first && lookUp(word.slice(cut));
    if (second) best = { uneven, sounds: [...first, ...second] };
  }
  return best?.sounds ?? null;
}

// Spelling to sound, tried in order at each place in the word. These are the
// letters the recording list gives each sound, with the commoner exceptions.
const SPELLINGS = [
  // endings
  [/(?<=.[aeiouy].*[td])ed$/, 'ih d'], [/(?<=[aeiouy].*[pkfsxh])ed$/, 't'], [/(?<=[aeiouy].*[^aeiou])ed$/, 'd'],
  [/(?<=[aeiouy].*(?:[sxzcg]|ch|sh))es$/, 'ih z'], [/(?<=[aeiouy].*[^aeiou])e(?=s?$)/, ''],
  [/tion/, 'sh ax n'], [/(?<=[aeiou])sion/, 'zh ax n'], [/sion/, 'sh ax n'], [/(?<=.)ture$/, 'ch axr'],
  [/(?<=.)ous$/, 'ax s'], [/(?<=[^aeiou])le$/, 'ax l'], [/(?<=[aeiouy].*)(?:er|or|ar)(?=s?$)/, 'axr'],
  [/(?<=[aeiouy].*)y$/, 'iy'], [/y$/, 'ay'], [/(?<=[aeiouy].*)a$/, 'ax'],
  // consonants written with more than one letter
  [/tch/, 'ch'], [/sch/, 's k'], [/ch/, 'ch'], [/sh/, 'sh'], [/ph/, 'f'], [/^th(?=[aeiou])/, 'th'], [/th/, 'th'],
  [/zh/, 'zh'], [/wh/, 'w'], [/^kn/, 'n'], [/^wr/, 'r'], [/^ps/, 's'], [/ck/, 'k'], [/qu/, 'k w'], [/q/, 'k'],
  [/dge?(?=$|[ei])/, 'jh'], [/igh/, 'ay'], [/(?<=au|ou)gh/, ''], [/gh/, 'g'], [/ng(?=$|s$)/, 'ng'], [/n(?=k)/, 'ng'],
  [/mb$/, 'm'], [/([bdfgklmnprstz])\1/, null], [/cc(?![eiy])/, 'k'],
  // vowels before r
  [/air|are(?=$|s)/, 'eh r'], [/ar/, 'aa r'], [/eer|ear/, 'ih r'], [/oor|ore?|oar/, 'ao r'], [/[eiu]re?/, 'er'],
  // vowels written with more than one letter
  [/eigh/, 'ey'], [/ai|ay|ei|ey(?=.)/, 'ey'], [/ee|ea|ie(?=.)|ey$/, 'iy'], [/ie$/, 'iy'], [/au|aw/, 'ao'],
  [/oo(?=k)/, 'uh'], [/oo|ue|ew|eu/, 'uw'], [/oa|oe/, 'ow'], [/ow$/, 'ow'], [/ou|ow/, 'aw'], [/oi|oy/, 'oy'],
  // long before a single consonant and an e
  [/a(?=[^aeiouwxyr]e(?:$|[sd]$))/, 'ey'], [/i(?=[^aeiouwxyr]e(?:$|[sd]$))/, 'ay'], [/o(?=[^aeiouwxyr]e(?:$|[sd]$))/, 'ow'],
  [/u(?=[^aeiouwxyr]e(?:$|[sd]$))/, 'uw'], [/e(?=[^aeiouwxyr]e(?:$|[sd]$))/, 'iy'], [/y(?=[^aeiouwxyr]e(?:$|[sd]$))/, 'ay'],
  // single letters
  [/o$/, 'ow'], [/i$/, 'iy'], [/u$/, 'uw'], [/e$/, 'iy'],
  [/a/, 'ae'], [/e/, 'eh'], [/i/, 'ih'], [/o/, 'aa'], [/u/, 'ah'], [/^y|y(?=[aeiou])/, 'y'], [/y/, 'ih'],
  [/c(?=[eiy])/, 's'], [/c/, 'k'], [/g(?=[ey])/, 'jh'], [/^x/, 'z'], [/x/, 'k s'], [/j/, 'jh'],
  [/[bdfghklmnprstvwz]/, null],  // itself
].map(([pattern, says]) => [new RegExp(pattern.source, 'y'), says]);

function soundOut(word) {
  if (!/[aeiouy]/.test(word)) return [...word].flatMap((letter) => lookUp(letter) ?? soundsOf(letter));  // letter by letter
  return soundsOf(word.replace(/'/g, ''));
}

function soundsOf(word) {
  const said = [];
  let at = 0;
  while (at < word.length) {
    let length = 1;
    for (const [pattern, says] of SPELLINGS) {
      pattern.lastIndex = at;
      const match = pattern.exec(word);
      if (!match) continue;
      length = match[0].length;
      said.push(...(says ?? match[0][0]).split(' ').filter(Boolean));
      break;
    }
    at += length;
  }
  return said;
}
