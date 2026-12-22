// Confetti for streaks and finishing.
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
