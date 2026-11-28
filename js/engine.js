// Substitution, load stepping, double progression and PR logic. Pure functions over state.
import { BUILTIN, PATTERNS } from './exercises.js';

export const BAND_LABELS = ['', 'Light', 'Medium', 'Heavy', 'X-Heavy', 'XX-Heavy'];
const FALLBACK_PENALTY = 35;
export const EXTEND_REPS = 4;

let custom = [];
let byId = new Map();
export function setCustomExercises(list) {
  custom = list || [];
  byId = new Map([...BUILTIN, ...custom].map((e) => [e.id, e]));
}
setCustomExercises([]);
export const allExercises = () => [...BUILTIN, ...custom];
export const ex = (id) => byId.get(id);

export const isAvailable = (e, profile) => !!e && e.equip.every((k) => profile.equip[k]);
const FULL = { equip: new Proxy({}, { get: () => true }) };

function score(e, slot, pattern, isFallback) {
  let s = e.rank - (isFallback ? FALLBACK_PENALTY : 0);
  const i = (slot.prefer || []).indexOf(e.id);
  if (i >= 0) s += 200 - i * 10;
  return s;
}

// Ranked candidates for a slot under a profile. Variants (harder bodyweight progressions) are
// excluded from auto-pick but included when listing choices.
export function candidates(slot, profile, { includeVariants = false } = {}) {
  const pats = [slot.pattern, ...(PATTERNS[slot.pattern]?.fallback || [])];
  const out = [];
  pats.forEach((p, pi) => {
    for (const e of allExercises()) {
      if (e.pattern !== p || !isAvailable(e, profile)) continue;
      if (e.variant && !includeVariants) continue;
      if (out.some((o) => o.ex.id === e.id)) continue;
      out.push({ ex: e, score: score(e, slot, p, pi > 0), fallback: pi > 0 });
    }
  });
  return out.sort((a, b) => b.score - a.score);
}

// Resolve a program slot to a concrete exercise for a profile.
export function resolveSlot(slot, profile, overrides = {}, used = new Set()) {
  const ideal = pick(candidates(slot, FULL), used);
  const ov = overrides[profile.id]?.[slot.id];
  if (ov && isAvailable(ex(ov), profile)) {
    return { ex: ex(ov), ideal, swapped: ideal && ideal.id !== ov, overridden: true };
  }
  const best = pick(candidates(slot, profile), used);
  return { ex: best, ideal, swapped: !!(best && ideal && best.id !== ideal.id), overridden: false };
}
function pick(list, used) {
  const free = list.find((c) => !used.has(c.ex.id));
  return (free || list[0])?.ex || null;
}
export function resolveDay(day, profile, overrides) {
  const used = new Set();
  return day.slots.map((slot) => {
    const r = resolveSlot(slot, profile, overrides, used);
    if (r.ex) used.add(r.ex.id);
    return { slot, ...r };
  });
}

// ---------- Loads ----------
const sortU = (a) => [...new Set(a)].sort((x, y) => x - y);
export function loadKind(e, profile) {
  if (e.load === 'bw') return e.weighted && profile.equip.vest ? 'bwplus' : 'bw';
  return e.load;
}
export function loadStep(e, profile) {
  switch (e.load) {
    case 'bb': return 2 * Math.min(...(profile.plates?.length ? profile.plates : [1.25]));
    case 'machine': return profile.machineStep || 2.5;
    case 'bw': return 2.5;
    default: return null;
  }
}
export function loadList(e, profile) {
  if (e.load === 'db') return sortU(profile.dbWeights || []);
  if (e.load === 'kb') return sortU(profile.kbWeights || []);
  if (e.load === 'band') return sortU(profile.bands?.length ? profile.bands : [1, 2, 3, 4]);
  return null;
}
export function stepLoad(e, profile, w, dir) {
  const list = loadList(e, profile);
  if (list) {
    if (!list.length) return w;
    if (dir > 0) return list.find((x) => x > w + 1e-9) ?? list[list.length - 1];
    return [...list].reverse().find((x) => x < w - 1e-9) ?? list[0];
  }
  const step = loadStep(e, profile) || 2.5;
  const min = e.load === 'bb' ? profile.bar ?? 20 : 0;
  const v = Math.round((w + dir * step) * 100) / 100;
  return Math.max(min, v);
}
export function nextLoad(e, profile, w) {
  const k = loadKind(e, profile);
  if (k === 'bw') return null;
  const list = loadList(e, profile);
  if (list) return list.find((x) => x > w + 1e-9) ?? null;
  return stepLoad(e, profile, w, 1);
}
export function roundLoad(e, profile, w) {
  const list = loadList(e, profile);
  if (list) {
    if (!list.length) return w;
    return list.reduce((b, x) => (Math.abs(x - w) < Math.abs(b - w) ? x : b), list[0]);
  }
  const step = loadStep(e, profile) || 2.5;
  const min = e.load === 'bb' ? profile.bar ?? 20 : 0;
  return Math.max(min, Math.round(w / step) * step);
}
export function defaultLoad(e, profile) {
  const list = loadList(e, profile);
  if (e.load === 'band') return list[Math.min(1, list.length - 1)] || 2;
  if (list) return list[Math.floor(list.length / 3)] ?? 0;
  if (e.load === 'bb') return profile.bar ?? 20;
  if (e.load === 'machine') return 20;
  return 0;
}
export function fmtLoad(e, w) {
  if (!e) return `${w}`;
  if (e.load === 'band') return BAND_LABELS[w] || `Band ${w}`;
  if (e.load === 'bw') return w > 0 ? `BW+${fmtNum(w)}` : 'BW';
  return fmtNum(w);
}
export const fmtNum = (n) => (n == null || isNaN(n) ? '–' : (Math.round(n * 100) / 100).toString());
export const unitFor = (e) => (e?.load === 'band' || (e?.load === 'bw') ? '' : 'kg');

// Plates per side for a barbell weight (greedy, assumes pairs of each listed plate).
export function platesFor(total, profile) {
  let side = (total - (profile.bar ?? 20)) / 2;
  if (side <= 0) return [];
  const out = [];
  for (const p of sortU(profile.plates || []).reverse()) {
    while (side >= p - 1e-9) { out.push(p); side -= p; }
  }
  return side > 0.01 ? null : out;
}

// ---------- Metrics ----------
export const e1rm = (w, r) => (r <= 0 ? 0 : r === 1 ? w : w * (1 + r / 30));
export const isLoadless = (e) => e?.load === 'bw' || e?.load === 'band';
export const setVolume = (e, s) => (isLoadless(e) ? 0 : s.w * s.r);

// All finished entries for an exercise, newest first.
export function historyFor(exId, sessions) {
  const out = [];
  for (const s of sessions) for (const en of s.exercises) if (en.exId === exId) out.push({ session: s, entry: en });
  return out.sort((a, b) => b.session.date.localeCompare(a.session.date) || b.session.id - a.session.id);
}

export function bestsFor(exId, sessions, extraSets = []) {
  const e = ex(exId);
  const best = { e1rm: 0, w: -1, reps: 0, n: 0 };
  const fold = (st) => {
    if (!st.done) return;
    if (!isLoadless(e)) best.e1rm = Math.max(best.e1rm, e1rm(st.w, st.r));
    if (isLoadless(e) && st.w > best.w) best.reps = 0;
    if (!isLoadless(e) || st.w >= best.w) best.reps = Math.max(best.reps, st.r);
    best.w = Math.max(best.w, st.w);
  };
  for (const { entry } of historyFor(exId, sessions)) { best.n++; entry.sets.forEach(fold); }
  extraSets.forEach(fold);
  return best;
}
// A set is a PR when it beats every prior session of the same exercise variation.
export function isPR(e, set, best) {
  if (!best || best.n === 0 || !set.r) return false;
  if (e.load === 'band' || e.load === 'bw') {
    if (set.w > best.w) return true;
    return set.w === best.w && set.r > best.reps;
  }
  return e1rm(set.w, set.r) > best.e1rm + 0.01 || set.w > best.w;
}

// ---------- Progression (double progression + bodyweight stages) ----------
// stage 0: normal range. 1: extended range (+reps). 2: tempo 3-1-1. 3: tempo + pause. Then harder variation.
export const STAGE_TEXT = ['', `add reps past the top of the range (up to +${EXTEND_REPS})`, 'slow 3-second lowering (tempo 3-1-1)', '3-second lowering plus a 2-second pause at the bottom'];
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

export function repRange(e, slot) {
  if (slot?.repsLocked || !e?.reps) return [slot?.repMin ?? 8, slot?.repMax ?? 12];
  return e.reps;
}

export function planEntry({ e, slot, profile, sessions, deload }) {
  const [min, max] = repRange(e, slot);
  const sets = deload ? Math.max(1, Math.ceil(slot.sets / 2)) : slot.sets;
  const hist = historyFor(e.id, sessions);
  const last = hist[0]?.entry || null;
  const lastReal = hist.find((h) => !h.session.deload)?.entry || null;
  const plan = { min, max, sets, stage: 0, hint: '', hintType: '', harder: null };
  const prevSets = last ? last.sets.filter((s) => s.done) : [];
  let w = defaultLoad(e, profile);
  let reps = Array(sets).fill(min);

  if (lastReal) {
    const done = lastReal.sets.filter((s) => s.done);
    const stage = lastReal.stage || 0;
    const top = stage === 1 ? max + EXTEND_REPS : max;
    const lw = done.length ? Math.max(...done.map((s) => s.w)) : w;
    const working = done.filter((s) => s.w === lw);
    const allHit = done.length >= (lastReal.plannedSets || sets) && working.length >= Math.min(done.length, lastReal.plannedSets || sets) && done.every((s) => s.r >= top);
    w = lw;
    plan.stage = stage;
    if (allHit) {
      const nl = nextLoad(e, profile, lw);
      if (nl != null) {
        w = nl; plan.stage = 0;
        plan.hint = `Go up to ${fmtLoad(e, nl)}${unitFor(e) ? ' kg' : ''}: you hit ${top} on every set last time.`;
        plan.hintType = 'up';
      } else if (stage < 3) {
        plan.stage = stage + 1;
        plan.hint = `Top of the range on every set and no heavier weight here. Next: ${STAGE_TEXT[plan.stage]}.`;
        plan.hintType = 'up';
      } else {
        plan.stage = 3;
        const h = e.harder && ex(e.harder);
        if (h && isAvailable(h, profile)) { plan.harder = h.id; plan.hint = `Ready for a harder variation: ${h.name}.`; }
        else plan.hint = 'Maxed this variation. Keep adding reps or slow the tempo further.';
        plan.hintType = 'up';
      }
      reps = Array(sets).fill(plan.stage === 1 ? max + 1 : min);
    } else {
      const t = stage === 1 ? max + EXTEND_REPS : max;
      reps = Array.from({ length: sets }, (_, i) => Math.min(t, (done[i]?.r ?? done[done.length - 1]?.r ?? min - 1) + 1));
      reps = reps.map((r) => Math.max(r, min));
      plan.hint = stage ? `${cap(STAGE_TEXT[stage])}. Add a rep where you can.` : `Beat last time: add a rep where you can.`;
      plan.hintType = 'same';
    }
  } else {
    plan.hint = isLoadless(e) ? 'First time: log what you get, stopping 1–2 reps short of failure.' : 'First time: pick a weight you could lift for 2–3 more reps.';
    plan.hintType = 'new';
  }

  if (deload) {
    if (!isLoadless(e)) w = roundLoad(e, profile, w * 0.85);
    reps = Array(sets).fill(min);
    plan.hint = 'Deload: lighter, fewer sets, stop 3–4 reps short of failure.';
    plan.hintType = 'deload';
  }
  const loadless = loadKind(e, profile) === 'bw';
  plan.sets = sets;
  plan.rows = reps.map((r, i) => ({ w: loadless ? 0 : w, r, rpe: null, done: false, pr: false, prev: prevSets[i] || null }));
  return plan;
}

// ---------- Weekly stats ----------
export function weekStart(d) {
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  const day = (x.getDay() + 6) % 7; // Monday start
  x.setDate(x.getDate() - day);
  return x;
}
export function sessionVolume(s) {
  let v = 0;
  for (const en of s.exercises) { const e = ex(en.exId); for (const st of en.sets) if (st.done) v += setVolume(e, st); }
  return v;
}
export function weeklyStats(sessions, target) {
  const now = new Date();
  const ws = weekStart(now).getTime();
  const thisWeek = sessions.filter((s) => new Date(s.date).getTime() >= ws);
  const key = (d) => weekStart(d).toDateString();
  const byWeek = new Map();
  for (const s of sessions) byWeek.set(key(s.date), (byWeek.get(key(s.date)) || 0) + 1);
  let streak = 0;
  const cur = weekStart(now);
  if ((byWeek.get(cur.toDateString()) || 0) < target) cur.setDate(cur.getDate() - 7); // this week still in progress
  while ((byWeek.get(cur.toDateString()) || 0) >= target) { streak++; cur.setDate(cur.getDate() - 7); }
  return {
    sessions: thisWeek.length,
    volume: thisWeek.reduce((a, s) => a + sessionVolume(s), 0),
    streak,
    sets: thisWeek.reduce((a, s) => a + s.exercises.reduce((b, e) => b + e.sets.filter((x) => x.done).length, 0), 0),
  };
}
