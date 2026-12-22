let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainValue = 0.08,
  delay = 0
): void {
  const ctx = getCtx();
  if (!ctx) return;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);

  gain.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
  gain.gain.exponentialRampToValueAtTime(gainValue, ctx.currentTime + delay + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + delay);
  osc.stop(ctx.currentTime + delay + duration + 0.02);
}

export const soundFx = {
  correct(muted: boolean) {
    if (muted) return;
    playTone(523.25, 0.14, 'triangle', 0.09, 0);
    playTone(659.25, 0.18, 'triangle', 0.09, 0.075);
  },
  wrong(muted: boolean) {
    if (muted) return;
    playTone(220, 0.18, 'sawtooth', 0.045, 0);
    playTone(174.61, 0.24, 'sawtooth', 0.04, 0.09);
  },
  pass(muted: boolean) {
    if (muted) return;
    playTone(392, 0.09, 'sine', 0.06, 0);
    playTone(349.23, 0.1, 'sine', 0.05, 0.05);
  },
  hint(muted: boolean) {
    if (muted) return;
    playTone(784, 0.12, 'sine', 0.06, 0);
    playTone(1046.5, 0.2, 'sine', 0.05, 0.08);
  },
  tick(muted: boolean) {
    if (muted) return;
    playTone(880, 0.045, 'square', 0.022, 0);
  },
  victory(muted: boolean) {
    if (muted) return;
    playTone(523.25, 0.16, 'triangle', 0.08, 0);
    playTone(659.25, 0.16, 'triangle', 0.08, 0.09);
    playTone(783.99, 0.18, 'triangle', 0.08, 0.18);
    playTone(1046.5, 0.36, 'triangle', 0.09, 0.27);
  },
  gameOver(muted: boolean) {
    if (muted) return;
    playTone(392, 0.2, 'triangle', 0.07, 0);
    playTone(329.63, 0.22, 'triangle', 0.07, 0.12);
    playTone(261.63, 0.35, 'triangle', 0.07, 0.24);
  },
};
