// Hybrid court audio adapter:
// Loads real `.ogg` assets from `./assets/audio/` with AudioBuffer caching
// and falls back transparently to distinct procedural Web Audio synthesis
// for swishes, rim clanks, monster dunks/alley-oops, blocks, steals, and special plays.

import type { PlayEvent } from '../types/game';

type CourtSfxId = 'swish' | 'rim' | 'whistle' | 'buzzer' | 'squeak' | 'crowd_pop' | 'dunk' | 'block' | 'steal';

let audioCtx: AudioContext | null = null;
const buffers = new Map<CourtSfxId, AudioBuffer>();
const loading = new Set<CourtSfxId>();
let noiseBuffer: AudioBuffer | null = null;
let preloaded = false;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  if (!preloaded) {
    preloaded = true;
    void preloadAll();
  }
  return audioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  const len = Math.floor(ctx.sampleRate * 0.6);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buf;
  return buf;
}

function playFilteredNoise(
  ctx: AudioContext,
  opts: {
    start?: number;
    duration: number;
    freqStart: number;
    freqEnd?: number;
    q?: number;
    filterType?: BiquadFilterType;
    gainPeak: number;
  },
) {
  const start = opts.start ?? ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType ?? 'bandpass';
  filter.Q.value = opts.q ?? 2.2;
  filter.frequency.setValueAtTime(opts.freqStart, start);
  if (opts.freqEnd !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), start + opts.duration);
  }
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, start);
  gain.gain.linearRampToValueAtTime(opts.gainPeak, start + Math.min(0.015, opts.duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.001, start + opts.duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(start);
  src.stop(start + opts.duration + 0.02);
}

async function tryLoad(id: CourtSfxId): Promise<void> {
  if (buffers.has(id) || loading.has(id) || typeof fetch === 'undefined') return;
  loading.add(id);
  const ctx = audioCtx;
  if (!ctx) return;
  for (const ext of ['ogg', 'mp3']) {
    try {
      const res = await fetch(`./assets/audio/${id}.${ext}`);
      if (!res.ok) continue;
      const arr = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      buffers.set(id, decoded);
      return;
    } catch {
      // fallback to procedural synthesis
    }
  }
}

function preloadAll(): Promise<void[]> {
  const ids: CourtSfxId[] = ['swish', 'rim', 'whistle', 'buzzer', 'squeak', 'crowd_pop'];
  return Promise.all(ids.map((id) => tryLoad(id)));
}

function playBuffer(id: CourtSfxId, volume = 0.65): boolean {
  const ctx = getCtx();
  const buf = buffers.get(id);
  if (!ctx || !buf) return false;
  const src = ctx.createBufferSource();
  const gain = ctx.createGain();
  src.buffer = buf;
  gain.gain.value = volume;
  src.connect(gain);
  gain.connect(ctx.destination);
  src.start();
  return true;
}

export function playBuzzer(muted: boolean) {
  if (muted) return;
  if (playBuffer('buzzer', 0.6)) return;
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(145, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(118, ctx.currentTime + 0.45);
  gain.gain.setValueAtTime(0.08, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.52);
}

export function playWhistle(muted: boolean) {
  if (muted) return;
  if (playBuffer('whistle', 0.55)) return;
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1750, ctx.currentTime);
  osc.frequency.setValueAtTime(1680, ctx.currentTime + 0.08);
  osc.frequency.setValueAtTime(1820, ctx.currentTime + 0.16);
  gain.gain.setValueAtTime(0.06, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.27);
}

export function playSwish(muted: boolean) {
  if (muted) return;
  if (playBuffer('swish', 0.6)) return;
  const ctx = getCtx();
  if (!ctx) return;
  // Crisp nylon net whip + subtle harmonic pop
  playFilteredNoise(ctx, { duration: 0.16, freqStart: 3600, freqEnd: 1700, q: 1.8, filterType: 'highpass', gainPeak: 0.09 });
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(520, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.08);
  gain.gain.setValueAtTime(0.04, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.13);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.14);
}

export function playRim(muted: boolean) {
  if (muted) return;
  if (playBuffer('rim', 0.48)) return;
  const ctx = getCtx();
  if (!ctx) return;
  // Metallic rim clank (dual inharmonic oscillators + short impact noise)
  const now = ctx.currentTime;
  for (const [freq, dur, vol] of [[415, 0.16, 0.055], [635, 0.12, 0.04]] as const) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.86, now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }
  playFilteredNoise(ctx, { duration: 0.06, freqStart: 1300, freqEnd: 600, q: 3.5, gainPeak: 0.07 });
}

export function playSqueak(muted: boolean) {
  if (muted) return;
  if (playBuffer('squeak', 0.35)) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(2450, now);
  osc.frequency.exponentialRampToValueAtTime(3250, now + 0.045);
  osc.frequency.exponentialRampToValueAtTime(2150, now + 0.1);
  gain.gain.setValueAtTime(0.035, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.12);
}

export function playCrowdPop(muted: boolean) {
  if (muted) return;
  if (playBuffer('crowd_pop', 0.55)) return;
  const ctx = getCtx();
  if (!ctx) return;
  playFilteredNoise(ctx, { duration: 0.42, freqStart: 620, freqEnd: 1150, q: 1.1, gainPeak: 0.085 });
}

/**
 * Monster Dunk / Alley-Oop SFX:
 * Optional rising lob whoosh -> heavy sub-bass slam -> metallic rim rattle -> crowd eruption.
 */
export function playDunk(muted: boolean, isAlleyOop = false) {
  if (muted) return;
  if (playBuffer('dunk', 0.7)) {
    playCrowdPop(false);
    return;
  }
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const hitAt = isAlleyOop ? now + 0.09 : now;

  if (isAlleyOop) {
    // Rising lob whoosh before the slam
    playFilteredNoise(ctx, { start: now, duration: 0.09, freqStart: 420, freqEnd: 1900, q: 2.8, gainPeak: 0.07 });
  }

  // Sub-bass backboard/rim slam
  const sub = ctx.createOscillator();
  const subGain = ctx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(148, hitAt);
  sub.frequency.exponentialRampToValueAtTime(42, hitAt + 0.18);
  subGain.gain.setValueAtTime(0.22, hitAt);
  subGain.gain.exponentialRampToValueAtTime(0.001, hitAt + 0.22);
  sub.connect(subGain);
  subGain.connect(ctx.destination);
  sub.start(hitAt);
  sub.stop(hitAt + 0.24);

  // Rim snap & metallic ring rattle
  playFilteredNoise(ctx, { start: hitAt, duration: 0.09, freqStart: 1650, freqEnd: 480, q: 3.2, gainPeak: 0.14 });
  for (const [freq, delay] of [[310, 0], [468, 0.015], [220, 0.04]] as const) {
    const ring = ctx.createOscillator();
    const rg = ctx.createGain();
    ring.type = 'triangle';
    ring.frequency.setValueAtTime(freq, hitAt + delay);
    ring.frequency.exponentialRampToValueAtTime(freq * 0.9, hitAt + delay + 0.26);
    rg.gain.setValueAtTime(0.06, hitAt + delay);
    rg.gain.exponentialRampToValueAtTime(0.001, hitAt + delay + 0.28);
    ring.connect(rg);
    rg.connect(ctx.destination);
    ring.start(hitAt + delay);
    ring.stop(hitAt + delay + 0.3);
  }

  // Crowd pop right after impact
  window.setTimeout(() => playCrowdPop(false), isAlleyOop ? 150 : 75);
}

/**
 * Rejection / Block SFX:
 * Hard leather slap transient + low chest thud + quick court squeak.
 */
export function playBlock(muted: boolean) {
  if (muted) return;
  if (playBuffer('block', 0.65)) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Hard slap transient
  playFilteredNoise(ctx, { start: now, duration: 0.065, freqStart: 920, freqEnd: 340, q: 2.0, gainPeak: 0.18 });
  // Low leather thump
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(210, now);
  osc.frequency.exponentialRampToValueAtTime(58, now + 0.11);
  gain.gain.setValueAtTime(0.18, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.14);

  // Quick sneaker squeak on landing
  window.setTimeout(() => playSqueak(false), 60);
}

/**
 * Steal / Pickpocket SFX:
 * Crisp fingertip poke + fast hardwood sneaker chirp signaling transition.
 */
export function playSteal(muted: boolean) {
  if (muted) return;
  if (playBuffer('steal', 0.6)) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Quick double-tap poke on the ball
  playFilteredNoise(ctx, { start: now, duration: 0.035, freqStart: 1900, freqEnd: 1100, q: 3.5, gainPeak: 0.12 });
  playFilteredNoise(ctx, { start: now + 0.045, duration: 0.04, freqStart: 2400, freqEnd: 1400, q: 4.0, gainPeak: 0.09 });

  // Sharp sneaker sprint chirp
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(2200, now + 0.06);
  osc.frequency.exponentialRampToValueAtTime(3400, now + 0.11);
  osc.frequency.exponentialRampToValueAtTime(2550, now + 0.16);
  gain.gain.setValueAtTime(0.045, now + 0.06);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now + 0.06);
  osc.stop(now + 0.19);
}

/**
 * Special Play / Buzzer / And-1 / ATO Playbook Stinger:
 * Crisp swish + quick arena organ triad + crowd swell.
 */
export function playSpecialPlay(muted: boolean) {
  if (muted) return;
  playSwish(false);
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + 0.05;
  const chord = [523.25, 659.25, 783.99];
  chord.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const start = now + i * 0.035;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.045, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.26);
  });
  window.setTimeout(() => playCrowdPop(false), 90);
}

/**
 * Routes any live match PlayEvent to its tailored sound signature.
 */
export function playMatchEventSfx(event: PlayEvent | null | undefined, muted: boolean) {
  if (muted || !event) return;
  const txt = `${event.text['pt-BR']} ${event.text.en}`;
  const isSpecialTag = txt.includes('[ATO') || txt.includes('AND-1') || txt.includes('E A FALTA') || txt.includes('🔥');

  switch (event.type) {
    case 'DUNK': {
      const isAlleyOop = txt.includes('PONTE AÉREA') || txt.includes('ALLEY-OOP');
      playDunk(false, isAlleyOop);
      break;
    }
    case 'BLOCK':
      playBlock(false);
      break;
    case 'STEAL':
      playSteal(false);
      break;
    case 'BUZZER':
    case 'RUN':
      playSpecialPlay(false);
      break;
    case '3PT_MAKE':
      if (isSpecialTag) {
        playSpecialPlay(false);
      } else {
        playSwish(false);
        window.setTimeout(() => playCrowdPop(false), 80);
      }
      break;
    case '2PT_MAKE':
      if (isSpecialTag) playSpecialPlay(false);
      else playSwish(false);
      break;
    case 'FT_MAKE':
      playSwish(false);
      break;
    case '2PT_MISS':
    case '3PT_MISS':
      playRim(false);
      break;
    case 'FOUL':
    case 'TIMEOUT':
      playWhistle(false);
      break;
    default:
      break;
  }
}

export function playFanfare(muted: boolean) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  const notes = [392, 523.25, 659.25, 783.99];
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const start = ctx.currentTime + idx * 0.11;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.07, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.37);
  });
}
