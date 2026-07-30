/**
 * RESURFACE — the main-menu theme. The one asset this game ships that isn't
 * synthesised at runtime, because somebody handed us an incredible track and
 * you don't argue with that. It loops over the lobby, and when you hit PLAY
 * it ducks out over a couple of seconds — the street goes quiet, the game
 * gets loud.
 *
 * Browsers only allow audio after a user gesture, so `setMenuMusic(true)`
 * may be refused on the very first frame; we retry on the next DOM
 * interaction (the same unlock dance sfx.ts does for the AudioContext).
 *
 * TWO ENCODINGS, and the order matters. The track is offered as WebM/Opus
 * first and AAC/m4a second, because AAC is a *licensed* codec: the Quest
 * Browser and official Chrome/Edge/Safari builds decode it, but plain
 * open-source Chromium builds ship without it and play silence. Opus covers
 * Chromium and Firefox everywhere and is the smaller file, so most players
 * fetch that; the m4a stays for Safari/iOS, which won't touch Opus in a
 * WebM container. The browser picks — that's what <source> election is for.
 */

const VOLUME = 0.55;
const FADE_IN = 1.6; // s — the lobby lights come up
const FADE_OUT = 2.2; // s — hitting PLAY pulls the fader down

/** Preference order: smaller-and-more-portable first, licensed second. */
const SOURCES: Array<[file: string, mime: string]> = [
  ['resurface.webm', 'audio/webm; codecs="opus"'],
  ['resurface.m4a', 'audio/mp4; codecs="mp4a.40.2"'],
];

let el: HTMLAudioElement | null = null;
let wanted = false; // should the theme be sounding right now?
let fadeTimer: number | null = null;

function ensureElement(): HTMLAudioElement | null {
  if (typeof document === 'undefined') return null;
  if (!el) {
    el = document.createElement('audio');
    el.loop = true;
    el.preload = 'auto';
    el.volume = 0;
    for (const [file, mime] of SOURCES) {
      const source = document.createElement('source');
      // BASE_URL is './' (vite.config base) — resolves next to index.html
      // both on the dev server and under the GitHub Pages subpath.
      source.src = `${import.meta.env.BASE_URL}audio/${file}`;
      source.type = mime;
      el.appendChild(source);
    }
    // If EVERY source is undecodable the element errors instead of playing,
    // and silent menus are miserable to debug — so say so out loud, once.
    el.addEventListener('error', () => {
      // eslint-disable-next-line no-console
      console.warn('[TWOT] the theme has no playable source in this browser');
    });
    // Parented (hidden) rather than detached: attached media elements are
    // the better-supported path across browsers, and it means the theme can
    // actually be inspected in devtools when someone asks why it's quiet.
    el.id = 'twot-theme';
    el.hidden = true;
    document.body.appendChild(el);
  }
  return el;
}

/** One retry path: the first gesture after a refused autoplay starts it. */
function unlock(): void {
  if (wanted) void tryPlay();
}

if (typeof window !== 'undefined') {
  for (const ev of ['pointerdown', 'click', 'keydown', 'touchstart']) {
    window.addEventListener(ev, unlock, { capture: true });
  }
}

async function tryPlay(): Promise<void> {
  const a = ensureElement();
  if (!a || !a.paused) return;
  try {
    await a.play();
  } catch {
    /* autoplay refused — the unlock listener will retry on the next tap */
  }
}

function fadeTo(target: number, seconds: number, thenPause: boolean): void {
  const a = ensureElement();
  if (!a) return;
  if (fadeTimer !== null) {
    clearInterval(fadeTimer);
    fadeTimer = null;
  }
  const STEP = 50; // ms
  const from = a.volume;
  const steps = Math.max(1, Math.round((seconds * 1000) / STEP));
  let i = 0;
  fadeTimer = window.setInterval(() => {
    i++;
    const t = i / steps;
    a.volume = from + (target - from) * t;
    if (i >= steps) {
      clearInterval(fadeTimer!);
      fadeTimer = null;
      a.volume = target;
      if (thenPause && target <= 0.001) a.pause();
    }
  }, STEP);
}

/**
 * The single dial: true in the lobby, false in a kickabout. Idempotent —
 * MenuSystem calls it on every state flip.
 */
export function setMenuMusic(on: boolean): void {
  wanted = on;
  const a = ensureElement();
  if (!a) return;
  if (on) {
    void tryPlay();
    fadeTo(VOLUME, FADE_IN, false);
  } else {
    fadeTo(0, FADE_OUT, true);
  }
}
