/**
 * Deterministic Pinterest search-phrase prediction, used when the LLM is unavailable
 * or returns something unusable. Pure functions, no I/O.
 */

export interface IdeaInput {
  kind: string;
  label: string;
  occasion?: string;
  eventTitle?: string;
  minutes?: number;
  style?: { makeupStyle?: string; hairEffort?: string };
  memories?: string[];
}

export interface IdeaResult {
  queries: string[];
  source: 'llm' | 'rules';
  relevant: boolean;
}

const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

export function monthName(d = new Date()) {
  return MONTHS[d.getMonth()];
}

/** Northern-hemisphere season (the app's default locale is en-US). */
export function seasonName(d = new Date()) {
  const m = d.getMonth();
  if (m <= 1 || m === 11) return 'winter';
  if (m <= 4) return 'spring';
  if (m <= 7) return 'summer';
  return 'fall';
}

const VISUAL_WORDS =
  /hair|braid|curl|makeup|make-up|lash|brow|lip|nail|manicure|outfit|dress|style|look|fashion|wear|shoe|heel|bag|purse|jewel|earring|necklace|accessor|skincare|skin|beard|shave|tattoo|wrap|gift|decor|table|flower|bouquet|hat|scarf|glasses|perfume|tan/i;

export const IRRELEVANT_KINDS = new Set(['wake', 'coffee', 'tidy']);
const FOOD_OCCASIONS = /brunch|date|party|birthday|picnic|guest|anniversary|holiday|christmas|easter|valentine|mother|father|celebrat/i;

/** Lower-case, collapse whitespace, keep 2..6 words. Returns null when unusable. */
export function cleanPhrase(raw: string): string | null {
  const words = raw
    .toLowerCase()
    .replace(/[^\p{L}\p{N}' -]+/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6);
  return words.length >= 2 ? words.join(' ') : null;
}

function finish(list: (string | null | undefined | false)[]): string[] {
  const out: string[] = [];
  for (const item of list) {
    if (!item) continue;
    const p = cleanPhrase(item);
    if (p && !out.includes(p)) out.push(p);
    if (out.length === 4) break;
  }
  return out;
}

const OCCASION_MAP: [RegExp, { long: string; short: string }][] = [
  [/date/i, { long: 'date night', short: 'date' }],
  [/interview/i, { long: 'job interview', short: 'interview' }],
  [/wedding/i, { long: 'wedding guest', short: 'wedding' }],
  [/gym|workout|fitness|yoga|pilates|run/i, { long: 'gym', short: 'gym' }],
  [/work|office|meeting|job|shift/i, { long: 'work', short: 'work' }],
  [/school/i, { long: 'school run', short: 'school' }],
  [/party|birthday|club|night out/i, { long: 'party', short: 'party' }],
  [/dinner|restaurant/i, { long: 'dinner', short: 'dinner' }],
  [/brunch/i, { long: 'brunch', short: 'brunch' }],
  [/church/i, { long: 'church', short: 'church' }],
  [/travel|flight|airport|trip/i, { long: 'travel', short: 'travel' }],
];

function occasionWords(occasion?: string, eventTitle?: string) {
  const src = `${occasion ?? ''} ${eventTitle ?? ''}`.trim();
  if (!src) return null;
  for (const [re, val] of OCCASION_MAP) if (re.test(src)) return val;
  const raw = cleanPhrase(`${occasion || eventTitle} x`)?.split(' ').slice(0, -1).slice(0, 2).join(' ');
  return raw ? { long: raw, short: raw } : null;
}

function makeupStyleWord(s?: string) {
  if (!s) return null;
  if (/minimal|natural|none|no.?makeup|light|fresh/i.test(s)) return 'natural';
  if (/glam|full|dramatic/i.test(s)) return 'soft glam';
  if (/bold|editorial|colou?r/i.test(s)) return 'bold';
  return null;
}

function timePhrase(minutes?: number) {
  if (!minutes || minutes <= 0) return null;
  if (minutes <= 5) return '5 minute';
  if (minutes <= 10) return '10 minute';
  if (minutes <= 15) return '15 minute';
  return null;
}

export function ruleIdeas(input: IdeaInput, now = new Date()): IdeaResult {
  const kind = input.kind.trim().toLowerCase();
  const label = input.label.trim();
  const occ = occasionWords(input.occasion, input.eventTitle);
  const minutes = input.minutes && input.minutes > 0 ? Math.round(input.minutes) : undefined;
  const time = timePhrase(minutes);
  const quick = minutes !== undefined && minutes <= 10 ? 'quick' : null;
  const month = monthName(now);
  const season = seasonName(now);
  const none: IdeaResult = { queries: [], source: 'rules', relevant: false };

  if (IRRELEVANT_KINDS.has(kind)) return none;

  let queries: string[] = [];
  switch (kind) {
    case 'makeup': {
      const style = makeupStyleWord(input.style?.makeupStyle);
      queries = finish([
        [quick ?? time, style ?? 'natural', occ?.long ?? 'everyday', 'makeup'].filter(Boolean).join(' '),
        `${style === 'soft glam' ? 'natural' : 'soft glam'} ${occ?.short ?? 'everyday'} makeup`,
        time && `${time} makeup routine`,
        occ ? `${occ.long} makeup look` : 'easy everyday makeup look',
      ]);
      break;
    }
    case 'hair': {
      const effort = input.style?.hairEffort ?? '';
      const low = /low|minimal|easy|none/i.test(effort);
      const high = /high|full|lots|glam/i.test(effort);
      queries = finish([
        `${time ?? (low || quick ? 'easy' : '')} hairstyles ${occ ? `for ${occ.short}` : 'for everyday'}`,
        occ ? `${occ.long} hairstyles` : 'quick everyday hairstyles',
        low && 'heatless hairstyles',
        high && `${occ?.short ?? 'elegant'} updo hairstyles`,
        `${season} hairstyle ideas`,
      ]);
      break;
    }
    case 'outfit':
      queries = finish([
        `cute ${occ?.short ?? 'everyday'} outfit ideas`,
        `${month} ${occ?.short ?? 'casual'} outfits`,
        `${season} ${occ?.long ?? ''} outfit ideas`,
      ]);
      break;
    case 'nails':
      queries = finish([
        `${quick ?? 'simple'} ${occ?.short ?? ''} nail ideas`,
        `${season} nails`,
        'easy diy nail art',
      ]);
      break;
    case 'skincare':
      queries = finish([
        `${time ?? 'simple'} morning skincare routine`,
        occ && /date|party|wedding|dinner/i.test(occ.long) ? 'glowy skin prep before makeup' : 'skincare before makeup',
        `${season} skincare routine`,
      ]);
      break;
    case 'shower':
      queries = finish([
        minutes && minutes <= 10 ? 'quick shower routine' : 'everything shower routine',
        'shower routine aesthetic',
        'self care shower essentials',
      ]);
      break;
    case 'shave':
      queries = finish(['grooming routine tips', 'clean shave routine', 'beard grooming styles']);
      break;
    case 'pack':
    case 'packing':
      queries = finish([
        `${occ?.short ?? 'everyday'} bag essentials`,
        `${occ?.short ?? 'day'} packing checklist`,
        "what's in my bag",
      ]);
      break;
    case 'workout':
      queries = finish([
        minutes ? `${minutes} minute workout` : 'quick full body workout',
        'quick full body workout',
        'gym workout plan',
      ]);
      break;
    case 'breakfast':
      if (!occ || !FOOD_OCCASIONS.test(`${input.occasion ?? ''} ${input.eventTitle ?? ''}`)) return none;
      queries = finish([`${occ.short} breakfast ideas`, 'pretty brunch ideas', 'quick healthy breakfast']);
      break;
    default: {
      if (!VISUAL_WORDS.test(label)) return none;
      queries = finish([
        `${label} ideas`,
        occ && `${occ.short} ${label} ideas`,
        time && `${time} ${label}`,
      ]);
    }
  }
  return { queries, source: 'rules', relevant: queries.length > 0 };
}
