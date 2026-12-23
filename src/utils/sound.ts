// Hybrid court audio adapter:
// Loads real `.ogg` assets from `./assets/audio/` with AudioBuffer caching
// and falls back transparently to procedural Web Audio synthesis.

type CourtSfxId = 'swish' | 'rim' | 'whistle' | 'buzzer' | 'squeak' | 'crowd_pop';

let audioCtx: AudioContext | null = null;
const buffers = new Map<CourtSfxId, AudioBuffer>();
const loading = new Set<CourtSfxId>();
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
      // silent fallback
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
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(520, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.08);
  gain.gain.setValueAtTime(0.05, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.15);
}

export function playRim(muted: boolean) {
  if (muted) return;
  if (playBuffer('rim', 0.5)) return;
  playSwish(muted);
}

export function playSqueak(muted: boolean) {
  if (muted) return;
  playBuffer('squeak', 0.35);
}

export function playCrowdPop(muted: boolean) {
  if (muted) return;
  playBuffer('crowd_pop', 0.55);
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
