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
  const done = new Set([...loop.done, ...(loop.skip ?? [])]);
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

// The harder loop also keeps `again` (missed this round: must be right twice) and `quick` (fast right answers in a row).
// A word answered right quickly twice in a row sits out the next round.
export const QUICK_MS = 4000;
export const newHardLoop = () => ({ round: 1, done: [], again: [], quick: {}, skip: [] });

export function answerHard(queue, loop, right, ms) {
  const [word, ...rest] = queue;
  const again = new Set(loop.again ?? []);
  const quick = { ...loop.quick };
  let done = loop.done;
  if (!right) {
    again.add(word.id);
    quick[word.id] = 0;
    rest.splice(2, 0, word);
  } else if (again.has(word.id)) {
    // Right after a miss: one more check later in the round.
    again.delete(word.id);
    quick[word.id] = 0;
    rest.splice(6, 0, word);
  } else {
    done = [...new Set([...done, word.id])];
    quick[word.id] = ms < QUICK_MS ? (quick[word.id] ?? 0) + 1 : 0;
  }
  return { queue: rest, loop: { ...loop, done, again: [...again], quick } };
}

export function nextHardRound(studied, loop, lastId) {
  const quick = { ...loop.quick };
  let skip = studied.filter((w) => quick[w.id] >= 2).map((w) => w.id);
  if (skip.length === studied.length) skip = []; // never an empty round
  skip.forEach((id) => { quick[id] = 0; });
  const queue = shuffle(studied.filter((w) => !skip.includes(w.id)));
  if (queue.length > 1 && queue[0].id === lastId) queue.push(queue.shift());
  return { queue, loop: { round: loop.round + 1, done: [], again: [], quick, skip } };
}
