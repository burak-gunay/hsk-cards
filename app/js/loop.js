// Endless practice: every studied word once per round, in a new order each round.
// `loop` is saved as { round, done }, so a long round can be finished over several days.
export const newLoop = () => ({ round: 1, done: [] });

export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Words studied since the round began join it.
export const remaining = (studied, loop) => {
  const done = new Set(loop.done);
  return studied.filter((w) => !done.has(w.id));
};

// Right: the word is finished for this round. Missed: it comes back after three others.
export function answer(queue, loop, right) {
  const [word, ...rest] = queue;
  if (right) loop = { ...loop, done: [...new Set([...loop.done, word.id])] };
  else rest.splice(3, 0, word);
  return { queue: rest, loop };
}

// A new round never opens with the word that closed the last one.
export function nextRound(studied, loop, lastId) {
  const queue = shuffle(studied);
  if (queue.length > 1 && queue[0].id === lastId) queue.push(queue.shift());
  return { queue, loop: { round: loop.round + 1, done: [] } };
}
