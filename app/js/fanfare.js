// Chimes and confetti. The sounds are made on the spot, so there are no audio files and they work offline.
import { state } from './store.js';

const C5 = 523.25;
const note = (semitones) => C5 * 2 ** (semitones / 12);
const SCALE = [0, 2, 4, 7, 9, 12];

// Each tune is a list of [start in seconds, pitch, length, loudness].
export const tunes = {
  // Two rising bells. They climb a little with every right answer in a row.
  right: (streak = 1) => {
    const up = SCALE[Math.min(streak, SCALE.length) - 1];
    return [[0, note(up + 4), 0.35, 0.16], [0.09, note(up + 7), 0.7, 0.18]];
  },
  wrong: () => [[0, note(-8), 0.28, 0.13], [0.13, note(-12), 0.45, 0.12]],
  done: () => [[0, note(0), 0.4, 0.13], [0.11, note(4), 0.4, 0.13], [0.22, note(7), 0.4, 0.13],
    [0.36, note(12), 1.3, 0.15], [0.36, note(7), 1.3, 0.07], [0.36, note(4), 1.3, 0.07]],
};

export function ring(ctx, tune, at) {
  for (const [start, pitch, length, loud] of tune) {
    // A quieter, shorter overtone makes it a bell and not a beep.
    for (const [times, share, fade] of [[1, 1, 1], [2, 0.25, 0.6], [3, 0.08, 0.35]]) {
      const tone = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = at + start;
      tone.frequency.value = pitch * times;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(loud * share, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + length * fade);
      tone.connect(gain).connect(ctx.destination);
      tone.start(t);
      tone.stop(t + length * fade + 0.02);
    }
  }
}

let ctx = null;
// Call from a tap: phones keep a page silent until then, and again after a phone call or a spell in the background.
export async function play(name, streak) {
  if (!state.settings.chimes) return;
  try {
    ctx ??= new AudioContext();
    const tapped = performance.now();
    if (ctx.state !== 'running') await ctx.resume();
    if (performance.now() - tapped > 500) return; // too late to belong to this tap
    ring(ctx, tunes[name](streak), ctx.currentTime + 0.01);
  } catch (e) {
    console.warn('No chime:', e);
  }
}

const COLORS = ['var(--green)', 'var(--amber)', 'var(--red)', 'var(--grid)'];
export function confetti(pieces = 60) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const layer = document.createElement('div');
  layer.className = 'confetti';
  layer.setAttribute('aria-hidden', 'true');
  const falls = Array.from({ length: pieces }, (_, i) => {
    const bit = document.createElement('i');
    bit.style.background = COLORS[i % COLORS.length];
    bit.style.left = `${50 + (Math.random() - 0.5) * 20}%`;
    layer.append(bit);
    return bit;
  });
  document.body.append(layer);
  const ends = falls.map((bit) => {
    const x = (Math.random() - 0.5) * innerWidth * 0.95;
    const up = -(0.12 + Math.random() * 0.3) * innerHeight;
    const turn = (Math.random() - 0.5) * 1080;
    return bit.animate([
      { transform: 'translate(0, 0) rotate(0deg)', opacity: 1, easing: 'cubic-bezier(.15,.7,.4,1)' },
      { transform: `translate(${x * 0.7}px, ${up}px) rotate(${turn * 0.4}deg)`, opacity: 1, offset: 0.3, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: `translate(${x}px, ${innerHeight * 0.65}px) rotate(${turn}deg)`, opacity: 0 },
    ], { duration: 1500 + Math.random() * 900, fill: 'forwards' }).finished;
  });
  Promise.allSettled(ends).then(() => layer.remove());
}

export function celebrate() {
  play('done');
  confetti();
}
