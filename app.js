'use strict';

/* 口 kǒu
   A typed word becomes a grid of mouths: one per pinyin letter in Chinese, one
   per sound in English. Both pages run this file; zh.js and en/en.js, loaded
   before it, say how their language is spelled out and tuned. Every card is
   painted on a single canvas from a sheet holding all of its clip's frames,
   and every sound is scheduled through Web Audio on one clock. Neither has a
   cap the way video players do (browsers stop at about 75 a page), so a
   sentence can run to hundreds of cards, and the overlaps land exactly. */

const CONFIG = {
  lead: 0.15,           // seconds from pressing Enter to the first sound, so nothing is scheduled late
  slideDuration: 0.75,  // seconds: the grid sliding away when the next word starts
  maxCards: 1000,       // longer text is cut where the board comes out a full rectangle
  sheetMemoryMB: 400,   // most memory a word's frames may take once unpacked; bigger frames step down to fit
  sheetPath: (size, letter) => `${LANGUAGE.assets}/sheets/${size}/${letter}.jpg`,
  soundPath: (letter) => `${LANGUAGE.assets}/sound/${letter}.m4a`,
  wordLeading: 1.2,     // line height of the typed word, against its size (20% more than solid)
  exportRate: 44100,    // samples per second in an exported file, as the clips were recorded
  readoutOpen: 0.3,     // seconds for the pinyin line to slide open or shut
};

const body = document.body;
const form = document.getElementById('composer');
const input = document.getElementById('word');
const stage = document.getElementById('stage');
const readout = document.getElementById('readout');
const hudTop = document.querySelector('.hud-top');
const hudBottom = document.querySelector('.hud-bottom');
const reader = document.getElementById('reader');
const canHover = matchMedia('(hover: hover)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const SIZES = Object.keys(SHEETS.tiers).map(Number).sort((a, b) => a - b);  // frame widths on offer

document.documentElement.style.setProperty('--slide', `${CONFIG.slideDuration}s`);
document.documentElement.style.setProperty('--word-tracking', `${LANGUAGE.wordTracking}em`);
document.documentElement.style.setProperty('--word-leading', CONFIG.wordLeading);

const audio = new (window.AudioContext || window.webkitAudioContext)();
let current = null; // the run on stage
let ready = !LANGUAGE.ready;  // whether words can be spelled out yet: English waits for its dictionary

/* ── The line of pinyin, or IPA ──────────────────────── */

// One line, cut off with an ellipsis; hovering or clicking shows all of it.
function renderReadout(syllables) {
  const spans = [];
  readoutMotion?.cancel();
  readout.classList.remove('open');
  readout.dataset.open = 'false';
  readout.replaceChildren(...syllables.flatMap((letters, n) => {
    const word = document.createElement('span');
    for (const { glyph } of letters) {
      const span = document.createElement('i');
      span.textContent = glyph;
      word.append(span);
      spans.push(span);
    }
    return n ? [' ', word] : [word];  // real spaces, so the full view can wrap between syllables
  }));
  markCut();
  return spans;
}

// Whether it runs past one line: measured with the lines laid out in full.
function markCut() {
  if (readout.dataset.open === 'true') return;
  readout.classList.add('open');
  const lines = readout.scrollHeight / parseFloat(getComputedStyle(readout).lineHeight);
  readout.classList.remove('open');
  readout.toggleAttribute('data-cut', lines > 1.5);
}

// The extra lines slide open upwards from the one shown, and back down.
let readoutMotion = null;

function setReadoutOpen(open) {
  if (String(open) === readout.dataset.open || (open && !readout.hasAttribute('data-cut'))) return;
  readout.dataset.open = String(open);

  const from = readout.getBoundingClientRect().height;
  readoutMotion?.cancel();
  readout.classList.add('open');  // every line laid out while it moves
  const to = open ? readout.scrollHeight : parseFloat(getComputedStyle(readout).lineHeight);

  const motion = readoutMotion = readout.animate(
    [{ height: `${from}px` }, { height: `${to}px` }],
    { duration: reducedMotion.matches ? 1 : CONFIG.readoutOpen * 1000, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'forwards' },
  );
  motion.onfinish = () => {
    if (!open) readout.classList.remove('open');  // back to one line with its ellipsis
    motion.cancel();                              // the height follows the text again
    if (readoutMotion === motion) readoutMotion = null;
  };
}

function showNote(text) {
  const note = document.createElement('span');
  note.className = 'note';
  note.textContent = ` ${text}`;
  readout.append(note);
  markCut();
}

// A mouse opens it by hovering; a finger by tapping, and tapping elsewhere shuts it.
// Moving, not just entering, opens it: the pointer may already be resting where a new line appears.
readout.addEventListener('pointermove', (event) => { if (event.pointerType === 'mouse') setReadoutOpen(true); });
readout.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') setReadoutOpen(false); });
readout.addEventListener('click', () => {
  if (!canHover.matches) setReadoutOpen(readout.dataset.open !== 'true');
});
document.addEventListener('click', (event) => {
  if (!canHover.matches && !readout.contains(event.target)) setReadoutOpen(false);
});

/* ── Letters: frame sheets and sounds ────────────────── */

const sheets = new Map();  // 'size/letter' → unpacked frame sheet
const sounds = new Map();  // letter → decoded sound

// A sentence can ask for 80 files at once; a connection dropped among them gets another go.
async function fetchOk(url, retries = 3) {
  let response;
  try {
    response = await fetch(url);
  } catch (error) {
    if (!retries) throw error;
    await new Promise((resolve) => setTimeout(resolve, 300));
    return fetchOk(url, retries - 1);
  }
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response;
}

function cached(map, key, load) {
  if (!map.has(key)) {
    const loading = load();
    loading.catch(() => map.delete(key));  // a later word can try again
    map.set(key, loading);
  }
  return map.get(key);
}

const loadSheet = (size, letter) => cached(sheets, `${size}/${letter}`, () =>
  fetchOk(CONFIG.sheetPath(size, letter)).then((r) => r.blob()).then((blob) => createImageBitmap(blob)));

const loadSound = (letter) => cached(sounds, letter, () =>
  fetchOk(CONFIG.soundPath(letter)).then((r) => r.arrayBuffer()).then((data) => audio.decodeAudioData(data)));

// Unpacked frames are large, so only the current word's are kept.
function forgetSheetsExcept(keep) {
  for (const [key, loading] of sheets) {
    if (keep.has(key)) continue;
    sheets.delete(key);
    loading.then((sheet) => sheet.close(), () => {});
  }
}

// The smallest frames that fill a card on this screen, stepped down if the
// word's letters would take more memory than the budget allows.
function frameSize(cellW, letters) {
  const needed = cellW * (window.devicePixelRatio || 1) * 0.9;  // a slight stretch is invisible
  let index = SIZES.findIndex((size) => size >= needed);
  if (index < 0) index = SIZES.length - 1;
  const bytes = (size) => letters.reduce((sum, l) => sum + SHEETS.frames[l] * size * (size * 3 / 4) * 4, 0);
  while (index > 0 && bytes(SIZES[index]) > CONFIG.sheetMemoryMB * 1e6) index -= 1;
  return SIZES[index];
}

// Browsers keep sound off until a click or key press; this runs inside one.
function unlockAudio() {
  if (audio.state !== 'running') audio.resume();
  const blip = audio.createBufferSource();  // iPhones also want a sound started in the gesture
  blip.buffer = audio.createBuffer(1, 1, audio.sampleRate);
  blip.connect(audio.destination);
  blip.start();
}

// The audio clock at the moment the speakers are actually sounding, so the
// pictures line up with what is heard rather than with what was scheduled.
function heardTime() {
  if (audio.getOutputTimestamp) {
    const { contextTime, performanceTime } = audio.getOutputTimestamp();
    if (performanceTime) return contextTime + (performance.now() - performanceTime) / 1000;
  }
  return audio.currentTime - (audio.outputLatency || audio.baseLatency || 0);
}

/* ── Stage ───────────────────────────────────────────── */

// The grid that gives the biggest cards for this many clips in the space
// available, so a long sentence fills about the same area as a short word.
// Spare cells stay empty at the end; when two shapes give equally big cards,
// the one with fewer empty cells wins (4 clips: 2×2, 11 or 12: 3×4).
function planGrid(count) {
  const { clientWidth: width, clientHeight: height } = stage;
  const side = parseFloat(getComputedStyle(hudTop).paddingLeft);
  const clear = Math.max(hudTop.getBoundingClientRect().bottom, height - hudBottom.getBoundingClientRect().top);
  const boxW = width - side * 2;
  const boxH = Math.max(height - clear * 2, height / 2);

  let best = null;
  for (let cols = 1; cols <= count; cols += 1) {
    const rows = Math.ceil(count / cols);
    const unit = Math.min(boxW / (cols * 4), boxH / (rows * 3));  // the footage is 4:3
    const empty = cols * rows - count;
    const bigger = !best || unit > best.unit * (1 + 1e-9);
    const same = best && Math.abs(unit - best.unit) <= best.unit * 1e-9;
    if (bigger || (same && empty < best.empty)) best = { cols, rows, unit, empty };
  }

  // Whole pixels, so neighbouring cards meet without a hairline between them.
  const cellW = Math.floor(best.unit * 4);
  const cellH = Math.floor(best.unit * 3);
  return {
    cols: best.cols,
    rows: best.rows,
    cellW,
    cellH,
    x: Math.round((width - best.cols * cellW) / 2),
    y: Math.round((height - best.rows * cellH) / 2),
  };
}

// Past the limit, the text is cut where the grid has no empty cells, so the
// board fills its whole rectangle instead of trailing off.
function fullCount(limit) {
  let count = limit;
  while (count > 1) {
    const { cols, rows } = planGrid(count);
    if (cols * rows === count) break;
    count -= 1;
  }
  return count;
}

function layoutGrid(run) {
  Object.assign(run, planGrid(run.cards.length));
  const { canvas, cols, rows, cellW, cellH } = run;

  // Sharp on high-density screens: the canvas has a pixel for every screen pixel.
  const density = window.devicePixelRatio || 1;
  canvas.style.width = `${cols * cellW}px`;
  canvas.style.height = `${rows * cellH}px`;
  canvas.width = Math.round(cols * cellW * density);
  canvas.height = Math.round(rows * cellH * density);
  run.paint.setTransform(density, 0, 0, density, 0, 0);
  canvas.style.transform = `translate3d(${run.x}px, ${run.y}px, 0)`;
}

// One pass over every card, once per screen refresh. Each card shows the frame
// for how long ago its sound began, so after its first pass it simply loops.
function paint(run) {
  if (run.dead) return;
  const now = heardTime();
  const resting = now >= run.end;
  const { paint: g, cols, rows, cellW, cellH, size } = run;
  const tileW = size;
  const tileH = size * 3 / 4;
  const sheetCols = SHEETS.tiers[size].cols;
  const { fps } = SHEETS;

  g.clearRect(0, 0, cols * cellW, rows * cellH);
  g.imageSmoothingQuality = 'high';
  g.font = `500 ${cellH * 0.11}px ${LANGUAGE.labelFont}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';

  run.cards.forEach((card, i) => {
    const speaking = now >= card.start && now < card.end;
    if (speaking !== card.speaking) {
      card.speaking = speaking;
      run.spans[i].classList.toggle('on', speaking);
    }
    if (now < card.start) return;  // the cell stays empty until its sound begins

    const frames = SHEETS.frames[card.clip];
    let frame = Math.floor((now - card.start) * fps) % frames;
    if (resting && reducedMotion.matches) frame = Math.min(frames - 1, Math.round(LANGUAGE.restFrames[card.clip] * fps));

    // Inset by a pixel so smoothing never pulls in the edge of the neighbouring frame.
    const sx = (frame % sheetCols) * tileW + 1;
    const sy = Math.floor(frame / sheetCols) * tileH + 1;
    const x = (i % cols) * cellW;
    const y = Math.floor(i / cols) * cellH;
    g.drawImage(card.sheet, sx, sy, tileW - 2, tileH - 2, x, y, cellW, cellH);
    g.fillText(card.glyph, x + cellW / 2, y + cellH / 2);
  });

  if (resting && body.dataset.state === 'playing') body.dataset.state = 'rest';
  run.raf = requestAnimationFrame(() => paint(run));
}

function dismiss(run) {
  if (!run) return;
  run.dead = true;
  cancelAnimationFrame(run.raf);
  run.sources.forEach((source) => source.stop());

  const right = run.canvas.getBoundingClientRect().right;
  run.canvas.style.transform = `translate3d(${-right - 40}px, 0, 0) ${run.canvas.style.transform}`;
  setTimeout(() => run.canvas.remove(), CONFIG.slideDuration * 1000);
}

/* ── Sequencing ──────────────────────────────────────── */

// The cards a text becomes, cut to the limit; opens marks the first of each word.
function lettersOf(syllables) {
  const letters = syllables.flatMap((word) => word.map((letter, i) => ({ ...letter, opens: i === 0 })));
  return letters.length > CONFIG.maxCards ? letters.slice(0, fullCount(CONFIG.maxCards)) : letters;
}

// When each card starts and ends, in seconds from the first. A pause between
// words is counted from the last of one word's voice to the first of the next's,
// as it is heard, not between clips, which open and close on a little silence.
function timesOf(letters, sounds) {
  let when = 0;
  let quiet = 0;  // when every voice so far has finished
  return letters.map(({ clip, opens }, i) => {
    const voice = voiceOf(sounds.get(clip));
    if (LANGUAGE.wordPause && opens && i) when = quiet + LANGUAGE.wordPause - voice.from;
    const start = when;
    const length = SHEETS.frames[clip] / SHEETS.fps;
    quiet = Math.max(quiet, start + voice.to);
    when += Math.max(length - LANGUAGE.overlap, LANGUAGE.minStep);
    return { start, end: start + length };
  });
}

// Where the voice begins and ends in a sound, in seconds: the stretch that is
// louder than a tenth of its loudest moment, measured in hundredths of a second.
const voices = new WeakMap();

function voiceOf(sound) {
  if (!voices.has(sound)) {
    const samples = sound.getChannelData(0);
    const step = Math.round(sound.sampleRate / 100);
    const levels = [];
    for (let at = 0; at + step <= samples.length; at += step) {
      let sum = 0;
      for (let i = at; i < at + step; i += 1) sum += samples[i] ** 2;
      levels.push(Math.sqrt(sum / step));
    }
    const floor = Math.max(...levels) / 10;
    const loud = (level) => level > floor;
    voices.set(sound, { from: levels.findIndex(loud) / 100, to: (levels.length - [...levels].reverse().findIndex(loud)) / 100 });
  }
  return voices.get(sound);
}

function showSilent(text) {
  renderReadout([]);
  if (text.trim()) showNote(LANGUAGE.notes.silent);
}

function perform(text) {
  if (!ready) {
    unlockAudio();  // while still inside the key press
    LANGUAGE.ready.then(() => { if (input.value === text) perform(text); });
    return;
  }

  const syllables = LANGUAGE.decompose(text);
  const letters = lettersOf(syllables);
  if (!letters.length) {
    showSilent(text);
    return;
  }

  dismiss(current);
  unlockAudio();

  const canvas = document.createElement('canvas');
  canvas.className = 'board';
  const run = current = {
    canvas,
    paint: canvas.getContext('2d'),
    cards: letters.map((letter) => ({ ...letter, start: Infinity, end: Infinity, speaking: false })),
    spans: renderReadout(syllables),
    sources: [],
    end: Infinity,
    dead: false,
    raf: 0,
  };

  layoutGrid(run);
  stage.append(canvas);
  body.dataset.state = 'playing';
  armForNextWord();

  const needed = [...new Set(letters.map(({ clip }) => clip))];
  run.size = frameSize(run.cellW, needed);
  forgetSheetsExcept(new Set(needed.map((letter) => `${run.size}/${letter}`)));

  // Every sound is scheduled up front on the audio clock, so overlaps are exact
  // however busy the page gets.
  Promise.all(needed.map((letter) => Promise.all([loadSheet(run.size, letter), loadSound(letter)]))).then((loaded) => {
    if (run.dead) return;
    const byLetter = new Map(needed.map((letter, i) => [letter, loaded[i]]));

    const zero = audio.currentTime + CONFIG.lead;
    const times = timesOf(run.cards, new Map(needed.map((letter) => [letter, byLetter.get(letter)[1]])));
    run.cards.forEach((card, i) => {
      const [sheet, sound] = byLetter.get(card.clip);
      card.sheet = sheet;
      card.start = zero + times[i].start;
      card.end = zero + times[i].end;

      const source = audio.createBufferSource();
      source.buffer = sound;
      source.connect(audio.destination);
      source.start(card.start);
      run.sources.push(source);
    });
    run.end = Math.max(...run.cards.map((card) => card.end));
    paint(run);
  }, (error) => {
    console.error(error);
    if (!run.dead) showNote(LANGUAGE.notes.failed);
  });
}

/* ── Export ──────────────────────────────────────────── */

// The whole text as one sound file, timed exactly as it plays. It is mixed faster
// than real time and apart from what is playing, and always at the recordings' own
// rate: the page's can drop to a phone call's when a headset is connected.
async function exportSound(text) {
  await LANGUAGE.ready;
  const letters = lettersOf(LANGUAGE.decompose(text));
  if (!letters.length) {
    showSilent(text);
    return;
  }

  const decoder = new OfflineAudioContext(2, 1, CONFIG.exportRate);
  const needed = [...new Set(letters.map(({ clip }) => clip))];
  const decoded = new Map(await Promise.all(needed.map(async (clip) => {
    const response = await fetchOk(CONFIG.soundPath(clip));
    return [clip, await decoder.decodeAudioData(await response.arrayBuffer())];
  })));

  const times = timesOf(letters, decoded);
  const length = Math.max(...letters.map(({ clip }, i) => times[i].start + decoded.get(clip).duration));
  const mixer = new OfflineAudioContext(2, Math.ceil(length * CONFIG.exportRate), CONFIG.exportRate);
  letters.forEach(({ clip }, i) => {
    const source = mixer.createBufferSource();
    source.buffer = decoded.get(clip);
    source.connect(mixer.destination);
    source.start(times[i].start);
  });
  save(wavOf(await mixer.startRendering()), `${fileName(text)}.wav`);
}

// 16-bit WAV. Where voices pile up past full volume, the whole file is turned
// down to fit rather than left to distort.
function wavOf(sound) {
  const channels = Array.from({ length: sound.numberOfChannels }, (_, n) => sound.getChannelData(n));
  let peak = 1;
  for (const samples of channels) for (const sample of samples) peak = Math.max(peak, Math.abs(sample));

  const frameBytes = channels.length * 2;
  const pcm = new Int16Array(sound.length * channels.length);
  channels.forEach((samples, n) => {
    for (let i = 0; i < samples.length; i += 1) pcm[i * channels.length + n] = Math.round(samples[i] / peak * 32767);
  });

  const header = new DataView(new ArrayBuffer(44));
  const tag = (at, word) => [...word].forEach((c, i) => header.setUint8(at + i, c.charCodeAt(0)));
  tag(0, 'RIFF'); header.setUint32(4, 36 + pcm.byteLength, true); tag(8, 'WAVE');
  tag(12, 'fmt '); header.setUint32(16, 16, true);
  header.setUint16(20, 1, true); header.setUint16(22, channels.length, true);
  header.setUint32(24, sound.sampleRate, true); header.setUint32(28, sound.sampleRate * frameBytes, true);
  header.setUint16(32, frameBytes, true); header.setUint16(34, 16, true);
  tag(36, 'data'); header.setUint32(40, pcm.byteLength, true);
  return new Blob([header, pcm], { type: 'audio/wav' });
}

// Named after the text, without what file systems refuse.
function fileName(text) {
  const name = text.replace(/[\\/:*?"<>|\s]+/g, ' ').trim();
  const short = [...name].slice(0, 40).join('').trim();
  return (short.length < name.length ? `${short}…` : short).replace(/^\.+/, '') || 'sound';
}

function save(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

const exportButton = document.getElementById('export');
exportButton.addEventListener('click', async () => {
  exportButton.disabled = true;  // one at a time
  try {
    await exportSound(input.value);
  } catch (error) {
    console.error(error);
    showNote(LANGUAGE.notes.failed);
  }
  exportButton.disabled = false;
});

/* ── Input ───────────────────────────────────────────── */

function armForNextWord() {
  if (!canHover.matches) return;
  input.focus();
  input.select();
}

// The word wraps at wordLine characters (wordLineTall on an upright screen), and
// its size is the largest at which those lines fit the screen.
function fitText() {
  const wordLine = innerWidth >= innerHeight ? LANGUAGE.wordLine : LANGUAGE.wordLineTall;
  const { perLine, lines } = LANGUAGE.fit(input.value, wordLine);
  input.style.setProperty('--per-line', perLine);
  input.style.setProperty('--lines', lines);
  input.style.height = '0px';
  input.style.height = `${input.scrollHeight}px`;  // punctuation can push a line over, so measure
}

function spellOut() {
  renderReadout(ready ? LANGUAGE.decompose(input.value) : []);
}

function onType() {
  dismiss(current);
  current = null;
  fitText();
  spellOut();
  body.dataset.state = input.value ? 'typing' : 'idle';
}

input.addEventListener('input', () => {
  if (input.value.includes('\n')) input.value = input.value.replace(/\n+/g, LANGUAGE.joiner);  // pasted line breaks
  onType();
});

// Enter plays the word, as it did when this was a one-line field; not while an
// input method is still composing characters.
input.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  form.requestSubmit();
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  perform(input.value);
});

document.getElementById('home').addEventListener('click', () => {
  input.value = '';
  onType();
  if (canHover.matches) input.focus();
});

/* ── 述 shù, the statement ───────────────────────────── */

// 述 shù plays the statement as the read page has it, paragraphs run together;
// Info opens that page. The page's own 述 shù takes you back to the statement
// playing: if it is already under way it simply carries on, otherwise it starts.
// Each page plays it in its own language.
const statementButton = document.getElementById('statement');
statementButton.dataset.word = [...reader.querySelectorAll(`[lang="${document.documentElement.lang}"]`)]
  .map((paragraph) => paragraph.textContent.trim()).join(LANGUAGE.joiner);

document.getElementById('reader-play').addEventListener('click', () => {
  const playing = current && body.dataset.state === 'playing' && input.value === statementButton.dataset.word;
  reader.close();
  if (!playing) statementButton.click();
});

document.getElementById('info').addEventListener('click', () => {
  reader.showModal();
  reader.scrollTop = 0;  // focusing the text can scroll its first lines under the heading
});

reader.addEventListener('close', () => {
  if (current) armForNextWord();
  else if (canHover.matches) input.focus();
});

document.querySelectorAll('[data-word]').forEach((button) => {
  button.addEventListener('click', () => {
    input.value = button.dataset.word;
    onType();
    perform(input.value);
  });
});

// The word no longer fills the page, so a click anywhere else still lands in it.
document.addEventListener('pointerup', (event) => {
  if (reader.open) return;  // leave selections on the read page alone
  if (current) armForNextWord();
  else if (canHover.matches && !event.target.closest('button, a, .readout, textarea')) input.focus();
});

window.addEventListener('resize', () => {
  fitText();
  markCut();
  if (current) layoutGrid(current);
});

fitText();

// Anything typed while the dictionary was on its way is spelled out when it lands.
LANGUAGE.ready?.then(() => {
  ready = true;
  if (body.dataset.state === 'typing') spellOut();
});
