/** Лёгкие синтезированные звуки (WebAudio), без внешних файлов. */

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, dur: number, type: OscillatorType, vol = 0.08, delay = 0): void {
  const ac = getCtx();
  if (!ac) return;
  try {
    const t = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + dur);
  } catch {
    /* noop */
  }
}

export const sfx = {
  click(enabled: boolean) {
    if (!enabled) return;
    tone(520, 0.06, 'sine', 0.04);
  },
  spin(enabled: boolean) {
    if (!enabled) return;
    tone(220, 0.09, 'square', 0.03);
    tone(330, 0.09, 'square', 0.03, 0.07);
    tone(440, 0.09, 'square', 0.03, 0.14);
  },
  stop(enabled: boolean) {
    if (!enabled) return;
    tone(300, 0.07, 'triangle', 0.06);
  },
  win(enabled: boolean) {
    if (!enabled) return;
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.07, i * 0.09));
  },
  bigWin(enabled: boolean) {
    if (!enabled) return;
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.22, 'triangle', 0.08, i * 0.08));
  },
  lose(enabled: boolean) {
    if (!enabled) return;
    tone(220, 0.18, 'sawtooth', 0.035);
    tone(160, 0.22, 'sawtooth', 0.035, 0.1);
  },
  crash(enabled: boolean) {
    if (!enabled) return;
    tone(400, 0.3, 'sawtooth', 0.05);
    tone(110, 0.45, 'square', 0.04, 0.08);
  },
  coin(enabled: boolean) {
    if (!enabled) return;
    tone(988, 0.08, 'square', 0.045);
    tone(1319, 0.14, 'square', 0.045, 0.06);
  },
  pop(enabled: boolean) {
    if (!enabled) return;
    tone(660, 0.08, 'sine', 0.05);
    tone(880, 0.1, 'sine', 0.05, 0.05);
  },
};
