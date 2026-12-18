// Wrong answers that are hard to rule out: they look or sound like the right one.
import { wrongChoices, threeDifferent } from './answers.js';
import { shuffle } from './loop.js';

// Characters that are easy to mix up by sight.
const GROUPS = ['大太天夫犬', '人入八', '日目白自田由电旦', '土士王主玉工', '己已', '午牛年干', '未末来米',
  '千干于', '木本术不', '问间们门', '买卖实', '见贝', '鸟乌马', '今令会冷', '休体什', '找我', '住往注', '去云',
  '儿几机', '力办为刀', '小少', '口回中', '东车', '左右在有', '白百的', '字学', '吗妈码马', '很得根跟',
  '话活', '他她它地也池', '视现', '课果', '客容', '京就景', '情请清晴睛', '钱钟铁', '饭馆饿', '读续',
  '说话语', '送选', '进近这远还', '早草', '朋明', '是走', '姐组', '洗先', '喝渴', '欢次', '快块',
  '热点', '外处', '里理', '风网', '夕多', '开井', '那哪', '吃气', '生星', '坐座', '毛手', '爸色', '男思',
  '昨作怎', '帮常', '体休', '还环', '级给经', '远园', '题提', '城成', '花化', '笑哭', '新亲', '树对',
  '影景', '历厉', '变弯', '使便', '借错', '数楼'];
const group = new Map();
GROUPS.forEach((g, i) => [...g].forEach((c) => group.set(c, [...(group.get(c) ?? []), i])));
const lookAlike = (a, b) => a !== b && (group.get(a) ?? []).some((i) => (group.get(b) ?? []).includes(i));

const toneless = (p) => p.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const syllables = (p) => toneless(p).split(/[\s'/]+/).filter(Boolean);

export function closeness(word, other) {
  const a = [...word.w], b = [...other.w];
  let score = 0;
  if (toneless(word.p).replace(/\s/g, '') === toneless(other.p).replace(/\s/g, '')) score += 4; // same sounds, other tones
  else if (syllables(word.p).some((s) => syllables(other.p).includes(s))) score += 2;
  if (a.some((c) => b.includes(c))) score += 3;
  if (a.some((c) => b.some((d) => lookAlike(c, d)))) score += 3;
  if (a.length === b.length) score += 1;
  if (word.pos === other.pos) score += 1;
  return score;
}

// The three closest, with ties in a new order each time.
export function harderChoices(word, words) {
  const scored = shuffle(wrongChoices(word, words)).map((w) => [w, closeness(word, w)]);
  return threeDifferent(scored.sort((x, y) => y[1] - x[1]).map(([w]) => w));
}
