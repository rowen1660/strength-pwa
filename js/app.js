import { icon } from './icons.js';
import { EQUIPMENT, PATTERNS } from './exercises.js';
import { INSTRUCTIONS } from './instructions.js';
import { TEMPLATES, ROLES, buildProgram, uid } from './programs.js';
import * as E from './engine.js';
import {
  S, loadAll, saveSettings, saveProfiles, saveProgram, saveOverrides, saveActive, addSession, deleteSession,
  addBW, deleteBW, saveCustom, deleteCustom, exportJSON, importJSON, wipeAll,
} from './store.js';

const { ex } = E;
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');
const VIEWS = {};
const ACTIONS = {};
let view = 'today';
const ui = { progEx: null, progMetric: 'e1rm', libQuery: '', libFilter: 'avail', openNotes: new Set(), confirmDel: null };

// ---------- helpers ----------
const profile = () => S.profiles.find((p) => p.id === S.settings.activeProfile) || S.profiles[0];
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.max(0, s % 60)).padStart(2, '0')}`;
const fmtDate = (iso, o = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(iso).toLocaleDateString('en-ZA', o);
const fmtKg = (v) => (v >= 10000 ? `${(v / 1000).toFixed(1)} t` : `${Math.round(v).toLocaleString('en-ZA')} kg`);
const restFor = (role) => (role === 'main' ? S.settings.restMain : role === 'sec' ? S.settings.restSec : S.settings.restAcc);
const thumb = (e, cls = 'ex-thumb') => (e?.img ? `<img class="${cls}" src="img/ex/${e.img}.jpg" alt="" loading="lazy">` : `<div class="${cls} ph">${icon('dumbbell')}</div>`);
const eqName = (id) => EQUIPMENT.find((q) => q.id === id)?.name || id;
const eqLabel = (e) => (e.equip.length ? e.equip.map(eqName).join(', ') : 'No equipment');
const loadName = { bb: 'Barbell', db: 'Dumbbell', kb: 'Kettlebell', machine: 'Machine / cable', band: 'Band', bw: 'Bodyweight' };

function toast(msg) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

function weekNo() {
  const start = new Date(S.settings.programStart + 'T00:00:00');
  const now = new Date(); now.setHours(0, 0, 0, 0);
  return Math.max(1, Math.floor((now - start) / (7 * 864e5)) + 1);
}
const isDeload = (w = weekNo()) => S.settings.deloadOn && w % S.settings.deloadEvery === 0;

// ---------- workout draft ----------
function slotFor(entry, day) {
  if (entry.adhoc) return { id: entry.uid, ...entry.adhoc };
  return (day || S.program.days.find((d) => d.id === S.active?.dayId))?.slots.find((s) => s.id === entry.slotId);
}
function entryFrom(slot, e, r, p, deload) {
  const plan = E.planEntry({ e, slot, profile: p, sessions: S.sessions, deload });
  return {
    uid: uid('e'), slotId: slot.id, exId: e.id, swappedFrom: r?.swapped ? r.ideal?.id : null, overridden: !!r?.overridden,
    role: slot.role, rest: slot.rest ?? restFor(slot.role), min: plan.min, max: plan.max, plannedSets: plan.sets,
    stage: plan.stage, hint: plan.hint, hintType: plan.hintType, harder: plan.harder, note: '', sets: plan.rows,
  };
}
function makeDraft(dayIdx) {
  const day = S.program.days[dayIdx] || S.program.days[0];
  const p = profile();
  const deload = isDeload();
  return {
    dayId: day.id, dayName: day.name, profileId: p.id, deload, week: weekNo(), startedAt: null, notes: '', persisted: false,
    exercises: E.resolveDay(day, p, S.overrides).filter((r) => r.ex).map((r) => entryFrom(r.slot, r.ex, r, p, deload)),
  };
}
function draft() {
  if (S.active && !S.program.days.some((d) => d.id === S.active.dayId) && !S.active.persisted) S.active = null;
  if (!S.active || !S.active.persisted) {
    const idx = S.active ? S.program.days.findIndex((d) => d.id === S.active.dayId) : S.program.next;
    S.active = makeDraft(Math.max(0, idx) % S.program.days.length);
  }
  return S.active;
}
function touch() { S.active.persisted = true; saveActive(); }
const hasDone = (d) => d.exercises.some((e) => e.sets.some((s) => s.done));
const findEntry = (u) => S.active.exercises.find((e) => e.uid === u);

function reresolve() {
  const d = S.active;
  if (!d || !d.persisted) return;
  const p = profile();
  const day = S.program.days.find((x) => x.id === d.dayId);
  const used = new Set(d.exercises.filter((e) => e.sets.some((s) => s.done)).map((e) => e.exId));
  d.exercises = d.exercises.map((en) => {
    if (en.sets.some((s) => s.done)) return en;
    const slot = slotFor(en, day);
    if (!slot) return en;
    if (en.adhoc) {
      if (E.isAvailable(ex(en.exId), p)) return en;
      const r = E.resolveSlot(slot, p, {}, used);
      return r.ex ? { ...entryFrom(slot, r.ex, r, p, d.deload), adhoc: en.adhoc, uid: en.uid } : en;
    }
    const r = E.resolveSlot(slot, p, S.overrides, used);
    if (!r.ex) return en;
    used.add(r.ex.id);
    return { ...entryFrom(slot, r.ex, r, p, d.deload), uid: en.uid, note: en.note };
  });
  d.profileId = p.id;
}

// ---------- rest timer ----------
const T = { end: 0, total: 0, label: '', fired: false, iv: null };
let audio = null;
let beepNodes = [];
function unlockAudio() {
  if (!S.settings.sound) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  } catch { audio = null; }
}
function scheduleBeep(secs) {
  beepNodes.forEach((n) => { try { n.stop(); } catch {} });
  beepNodes = [];
  if (!audio || !S.settings.sound) return;
  const t0 = audio.currentTime + Math.max(0, secs);
  [0, 0.25, 0.5].forEach((off, i) => {
    const o = audio.createOscillator(); const g = audio.createGain();
    o.type = 'sine'; o.frequency.value = i === 2 ? 1320 : 880;
    g.gain.setValueAtTime(0.0001, t0 + off);
    g.gain.exponentialRampToValueAtTime(0.5, t0 + off + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.18);
    o.connect(g).connect(audio.destination);
    o.start(t0 + off); o.stop(t0 + off + 0.2);
    beepNodes.push(o);
  });
}
function startTimer(secs, label) {
  T.total = secs; T.end = Date.now() + secs * 1000; T.label = label; T.fired = false;
  localStorage.setItem('timer', JSON.stringify(T));
  scheduleBeep(secs);
  runTimer();
}
function adjustTimer(d) {
  if (!T.end) return;
  const rem = Math.max(0, T.end - Date.now()) / 1000 + d;
  T.end = Date.now() + Math.max(0, rem) * 1000; T.total = Math.max(T.total + d, 1); T.fired = rem <= 0;
  localStorage.setItem('timer', JSON.stringify(T));
  if (rem > 0) scheduleBeep(rem);
  tickTimer();
}
function stopTimer() {
  T.end = 0; clearInterval(T.iv); T.iv = null; localStorage.removeItem('timer');
  scheduleBeep(-1); beepNodes.forEach((n) => { try { n.stop(); } catch {} });
  $('.timer')?.remove(); app.classList.remove('has-timer');
}
function runTimer() {
  clearInterval(T.iv);
  T.iv = setInterval(tickTimer, 250);
  tickTimer();
}
function tickTimer() {
  if (!T.end) return;
  let el = $('.timer');
  if (!el) {
    el = document.createElement('div');
    el.className = 'timer';
    el.innerHTML = `<div class="bar"></div><button class="x" data-a="timer-stop" aria-label="Skip rest">${icon('x')}</button>
      <div class="lbl"></div><div class="main"><button class="adj" data-a="timer-adj" data-d="-15">−15</button>
      <div class="clock num"></div><button class="adj" data-a="timer-adj" data-d="15">+15</button></div>`;
    document.body.appendChild(el);
    app.classList.add('has-timer');
  }
  const rem = Math.ceil((T.end - Date.now()) / 1000);
  el.querySelector('.clock').textContent = rem > 0 ? fmtTime(rem) : 'Go';
  el.querySelector('.lbl').textContent = rem > 0 ? `Rest · ${T.label}` : 'Rest done · next set';
  el.querySelector('.bar').style.width = `${Math.max(0, Math.min(100, (rem / T.total) * 100))}%`;
  if (rem <= 0 && !T.fired) {
    T.fired = true;
    el.classList.add('done');
    navigator.vibrate?.([250, 120, 250]);
  } else if (rem > 0) el.classList.remove('done');
  if (rem < -45) stopTimer();
}
ACTIONS['timer-stop'] = () => stopTimer();
ACTIONS['timer-adj'] = (el) => adjustTimer(+el.dataset.d);

// ---------- sheets ----------
let sheet = null;
function openSheet(fn, opts = {}) {
  sheet = { fn, ...opts };
  renderSheet(true);
}
function renderSheet(fresh) {
  let bd = $('.backdrop'); let sh = $('.sheet');
  if (!sheet) { bd?.remove(); sh?.remove(); document.body.style.overflow = ''; return; }
  if (!bd) { bd = document.createElement('div'); bd.className = 'backdrop'; bd.dataset.a = 'sheet-close'; document.body.appendChild(bd); }
  if (!sh) { sh = document.createElement('div'); sh.className = 'sheet'; document.body.appendChild(sh); }
  sh.classList.toggle('full', !!sheet.full);
  const top = sh.scrollTop;
  sh.innerHTML = `<div class="grab"></div>${sheet.fn()}`;
  if (!fresh) sh.scrollTop = top; else sh.scrollTop = 0;
  document.body.style.overflow = 'hidden';
  sheet.after?.(sh);
}
function closeSheet() { sheet = null; renderSheet(); }
ACTIONS['sheet-close'] = closeSheet;
function refresh() { render(); if (sheet) renderSheet(); }

// ---------- keypad ----------
function openKeypad({ title, value, unit, decimals = true, onOk }) {
  const K = { str: value ? String(value) : '', fresh: true };
  openSheet(() => `
    <div class="sheet-head"><h3 class="grow">${esc(title)}</h3></div>
    <div class="keypad-disp num">${esc(K.str || '0')}<small>${esc(unit || '')}</small></div>
    <div class="keypad">
      ${['1', '2', '3', '4', '5', '6', '7', '8', '9', decimals ? '.' : '', '0', '⌫'].map((k) => `<button data-a="kp-key" data-k="${k}" ${k ? '' : 'disabled style="visibility:hidden"'}>${k}</button>`).join('')}
      <button class="ok" style="grid-column: span 3" data-a="kp-ok">Done</button>
    </div>`);
  sheet.K = K; sheet.onOk = onOk;
}
ACTIONS['kp-key'] = (el) => {
  const K = sheet.K; const k = el.dataset.k;
  if (K.fresh) { K.str = ''; K.fresh = false; }
  if (k === '⌫') K.str = K.str.slice(0, -1);
  else if (k === '.') { if (!K.str.includes('.')) K.str = (K.str || '0') + '.'; }
  else if (K.str.length < 6) K.str = K.str === '0' ? k : K.str + k;
  renderSheet();
};
ACTIONS['kp-ok'] = () => {
  const v = parseFloat(sheet.K.str);
  const fn = sheet.onOk;
  closeSheet();
  if (!isNaN(v)) fn(v);
};

// ---------- TODAY ----------
VIEWS.today = () => {
  const d = draft();
  const p = profile();
  const days = S.program.days;
  const dayIdx = days.findIndex((x) => x.id === d.dayId);
  const doneSets = d.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);
  const totalSets = d.exercises.reduce((a, e) => a + e.sets.length, 0);
  const deloadIn = S.settings.deloadOn ? S.settings.deloadEvery - (weekNo() % S.settings.deloadEvery) : null;
  return `
  <div class="topbar">
    <div><div class="muted small">${fmtDate(new Date().toISOString(), { weekday: 'long', day: 'numeric', month: 'long' })}</div><h1>Today</h1></div>
    <span class="badge ${d.deload ? 'acc' : ''}">Week ${weekNo()}${d.deload ? ' · Deload' : ''}</span>
  </div>
  <button class="profilebar" data-a="profiles">
    <span class="ic">${icon(p.icon || 'dumbbell')}</span>
    <span class="grow"><span class="lbl">Equipment</span><div class="ellipsis" style="font-weight:650">${esc(p.name)}</div></span>
    <span class="switch">Switch ${icon('chevron-down')}</span>
  </button>
  <div class="scrollx" style="margin-top:14px">
    ${days.map((x, i) => `<button class="chip ${i === dayIdx ? 'on' : ''}" data-a="pick-day" data-i="${i}">${esc(x.name)}${i === S.program.next && i !== dayIdx ? ' · next' : ''}</button>`).join('')}
  </div>
  <div class="dayhead row between">
    <div><h3 style="font-size:22px">${esc(d.dayName)}</h3>
    <div class="muted small">${d.exercises.length} exercises · ${doneSets}/${totalSets} sets${d.persisted && d.startedAt ? ` · started ${new Date(d.startedAt).toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' })}` : ''}</div></div>
  </div>
  ${d.deload ? `<div class="banner">${icon('layers')}<span>Deload week: half the sets, ~85% weight, stop 3–4 reps short. Recover, then push again.</span></div>`
    : deloadIn && deloadIn <= 1 ? `<div class="banner" style="background:var(--s2);color:var(--muted)">${icon('layers')}<span>Deload next week.</span></div>` : ''}
  ${d.exercises.length ? d.exercises.map((en) => exCard(en, p)).join('') : `<div class="card empty">${icon('dumbbell')}<div>No exercises match this equipment. Add one below or switch profile.</div></div>`}
  <div class="row" style="margin-top:14px"><button class="btn block" data-a="add-ex">${icon('plus')} Add exercise</button></div>
  <h2>Session notes</h2>
  <textarea class="note-in" rows="2" placeholder="Sleep, energy, anything worth remembering" data-in="session-note">${esc(d.notes)}</textarea>
  <button class="btn primary big block" style="margin-top:16px" data-a="finish">${icon('circle-check')} Finish workout</button>
  ${d.persisted ? `<button class="btn ghost block" style="margin-top:6px;color:var(--muted)" data-a="discard">Discard workout</button>` : ''}
  `;
};

function exCard(en, p) {
  const e = ex(en.exId);
  if (!e) return '';
  const kind = E.loadKind(e, p);
  const complete = en.sets.length && en.sets.every((s) => s.done);
  const reps = `${en.min}–${en.stage === 1 ? en.max + E.EXTEND_REPS : en.max}`;
  const from = en.swappedFrom && ex(en.swappedFrom);
  return `
  <div class="ex ${complete ? 'complete' : ''}">
    <div class="ex-head">
      <button data-a="info" data-id="${e.id}">${thumb(e)}</button>
      <div class="grow">
        <button class="ex-name" data-a="info" data-id="${e.id}">${esc(e.name)}</button>
        <div class="ex-meta">${en.plannedSets} × ${reps}${e.load === 'bw' && kind === 'bw' ? '' : ''} · rest ${fmtTime(en.rest)}</div>
        ${from ? `<div class="swapnote">${icon('arrow-left-right')}<span>${en.overridden ? 'Your pick, replaces' : 'Replaces'} ${esc(from.name)}</span></div>` : ''}
      </div>
      <button class="iconbtn" data-a="swap" data-u="${en.uid}" aria-label="Swap exercise">${icon('arrow-left-right')}</button>
    </div>
    ${en.hint ? `<div class="hint ${en.hintType === 'up' ? 'up' : ''}">${icon(en.hintType === 'up' ? 'arrow-up' : en.hintType === 'deload' ? 'layers' : 'info')}<span>${esc(en.hint)}${en.harder ? ` <button class="chip soft" style="min-height:28px;margin-top:6px" data-a="apply-harder" data-u="${en.uid}">Switch to ${esc(ex(en.harder).name)}</button>` : ''}</span></div>` : ''}
    <div style="margin-top:6px">${en.sets.map((s, i) => setRow(en, e, s, i, kind, p)).join('')}</div>
    ${ui.openNotes.has(en.uid) || en.note ? `<textarea class="note-in" rows="2" placeholder="Note for ${esc(e.name)}" data-in="ex-note" data-u="${en.uid}">${esc(en.note)}</textarea>` : ''}
    <div class="ex-foot">
      <button class="chip" data-a="add-set" data-u="${en.uid}">${icon('plus')} Set</button>
      ${en.sets.some((s) => !s.done) ? `<button class="chip" data-a="del-set" data-u="${en.uid}">${icon('minus')} Set</button>` : ''}
      ${!en.note && !ui.openNotes.has(en.uid) ? `<button class="chip" data-a="open-note" data-u="${en.uid}">${icon('notebook-pen')} Note</button>` : ''}
      <button class="chip" data-a="timer-start" data-u="${en.uid}">${icon('timer')} Rest</button>
      ${!en.sets.some((s) => s.done) ? `<button class="chip" style="margin-left:auto;color:var(--muted)" data-a="remove-ex" data-u="${en.uid}">${icon('trash-2')}</button>` : ''}
    </div>
  </div>`;
}

function setRow(en, e, s, i, kind, p) {
  const prev = s.prev ? `Last ${E.fmtLoad(e, s.prev.w)}${E.unitFor(e) ? ' kg' : ''} × ${s.prev.r}${s.prev.rpe ? ` @${s.prev.rpe}` : ''}` : 'No history';
  const plates = e.load === 'bb' ? E.platesFor(s.w, p) : null;
  const wDisabled = kind === 'bw';
  return `
  <div class="set ${s.done ? 'done' : ''}">
    <div class="set-top"><span class="set-n">${i + 1}</span><span class="ellipsis">${prev}</span>
      ${s.pr ? `<span class="prtag">${icon('trophy')}PR</span>` : ''}
      ${plates && plates.length ? `<span class="ellipsis" style="color:var(--dim)">${plates.join('+')}/side</span>` : ''}
      <button class="rpe ${s.rpe ? 'on' : ''}" data-a="rpe" data-u="${en.uid}" data-i="${i}">RPE ${s.rpe ?? '–'}</button></div>
    <div class="set-ctl">
      <div class="stepper ${wDisabled ? 'disabled' : ''}">
        <button data-a="w" data-d="-1" data-u="${en.uid}" data-i="${i}" ${wDisabled ? 'disabled' : ''} aria-label="Less weight">${icon('minus')}</button>
        <button class="val" data-a="kp-w" data-u="${en.uid}" data-i="${i}" ${wDisabled ? 'disabled' : ''}><b>${esc(E.fmtLoad(e, wDisabled ? 0 : s.w))}</b><small>${e.load === 'band' ? 'band' : e.load === 'bw' ? (wDisabled ? 'body' : '+kg') : 'kg'}</small></button>
        <button data-a="w" data-d="1" data-u="${en.uid}" data-i="${i}" ${wDisabled ? 'disabled' : ''} aria-label="More weight">${icon('plus')}</button>
      </div>
      <div class="stepper">
        <button data-a="r" data-d="-1" data-u="${en.uid}" data-i="${i}" aria-label="Fewer reps">${icon('minus')}</button>
        <button class="val" data-a="kp-r" data-u="${en.uid}" data-i="${i}"><b>${s.r}</b><small>reps</small></button>
        <button data-a="r" data-d="1" data-u="${en.uid}" data-i="${i}" aria-label="More reps">${icon('plus')}</button>
      </div>
      <button class="tick" data-a="tick" data-u="${en.uid}" data-i="${i}" aria-label="Set done">${icon('check')}</button>
    </div>
  </div>`;
}

const cur = (el) => { const en = findEntry(el.dataset.u); return { en, s: en?.sets[+el.dataset.i], e: ex(en?.exId) }; };
ACTIONS.w = (el) => {
  const { en, s, e } = cur(el); if (!s) return;
  const old = s.w;
  s.w = E.stepLoad(e, profile(), s.w, +el.dataset.d);
  en.sets.forEach((x, j) => { if (j > +el.dataset.i && !x.done && x.w === old) x.w = s.w; });
  touch(); render();
};
ACTIONS.r = (el) => { const { s } = cur(el); if (!s) return; s.r = Math.max(0, s.r + +el.dataset.d); touch(); render(); };
ACTIONS['kp-w'] = (el) => {
  const { en, s, e } = cur(el); if (!s) return;
  if (e.load === 'band') return openBandPicker(en, s, e);
  const i = +el.dataset.i; const old = s.w;
  openKeypad({ title: `${e.name} · set ${i + 1}`, value: s.w, unit: 'kg', onOk: (v) => {
    s.w = v; en.sets.forEach((x, j) => { if (j > i && !x.done && x.w === old) x.w = v; }); touch(); render();
  } });
};
ACTIONS['kp-r'] = (el) => {
  const { s, e } = cur(el); if (!s) return;
  openKeypad({ title: `${e.name} · reps`, value: s.r, unit: 'reps', decimals: false, onOk: (v) => { s.r = Math.round(v); touch(); render(); } });
};
function openBandPicker(en, s, e) {
  openSheet(() => `<div class="sheet-head"><h3>Band tension</h3></div>
    <div class="list">${E.loadList(e, profile()).map((b) => `<button class="li" data-a="band-pick" data-b="${b}"><span class="grow">${E.BAND_LABELS[b]}</span>${s.w === b ? icon('check') : ''}</button>`).join('')}</div>`);
  sheet.pick = (b) => { s.w = b; touch(); closeSheet(); render(); };
}
ACTIONS['band-pick'] = (el) => sheet.pick(+el.dataset.b);
ACTIONS.rpe = (el) => {
  const { s } = cur(el); if (!s) return;
  openSheet(() => `<div class="sheet-head"><h3 class="grow">RPE</h3><span class="muted small">10 = no reps left</span></div>
    <div class="chips">${[null, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((v) => `<button class="chip ${s.rpe === v ? 'on' : ''}" style="min-height:48px;min-width:64px;justify-content:center" data-a="rpe-pick" data-v="${v ?? ''}">${v ?? 'None'}</button>`).join('')}</div>`);
  sheet.pick = (v) => { s.rpe = v; touch(); closeSheet(); render(); };
};
ACTIONS['rpe-pick'] = (el) => sheet.pick(el.dataset.v ? +el.dataset.v : null);
ACTIONS.tick = (el) => {
  const { en, s, e } = cur(el); if (!s) return;
  unlockAudio();
  s.done = !s.done;
  if (s.done) {
    S.active.startedAt ||= new Date().toISOString();
    const earlier = S.active.exercises.filter((x) => x.exId === e.id).flatMap((x) => x.sets).filter((x) => x !== s && x.done);
    s.pr = E.isPR(e, s, E.bestsFor(e.id, S.sessions, earlier));
    if (s.pr) toast(`New PR · ${e.name}`);
    const i = +el.dataset.i;
    const more = en.sets.some((x) => !x.done);
    startTimer(en.rest, more ? `${e.name} · set ${Math.min(en.sets.length, i + 2)}` : 'Next exercise');
  } else s.pr = false;
  touch(); render();
};
ACTIONS['add-set'] = (el) => {
  const en = findEntry(el.dataset.u); const last = en.sets[en.sets.length - 1] || { w: 0, r: en.min };
  en.sets.push({ w: last.w, r: last.r, rpe: null, done: false, pr: false, prev: null }); touch(); render();
};
ACTIONS['del-set'] = (el) => {
  const en = findEntry(el.dataset.u);
  for (let i = en.sets.length - 1; i >= 0; i--) if (!en.sets[i].done) { en.sets.splice(i, 1); break; }
  touch(); render();
};
ACTIONS['open-note'] = (el) => { ui.openNotes.add(el.dataset.u); render(); $(`[data-in="ex-note"][data-u="${el.dataset.u}"]`)?.focus(); };
ACTIONS['remove-ex'] = (el) => { S.active.exercises = S.active.exercises.filter((e) => e.uid !== el.dataset.u); touch(); render(); };
ACTIONS['timer-start'] = (el) => { unlockAudio(); const en = findEntry(el.dataset.u); startTimer(en.rest, ex(en.exId).name); };
ACTIONS['pick-day'] = (el) => {
  const i = +el.dataset.i;
  const go = () => { S.active = makeDraft(i); S.active.persisted = true; saveActive(); render(); };
  if (S.active?.persisted && hasDone(S.active)) {
    openSheet(() => `<div class="sheet-head"><h3>Switch day?</h3></div><p class="muted">You have logged sets in ${esc(S.active.dayName)}. Switching discards them.</p>
      <button class="btn danger block big" data-a="confirm">Discard and switch</button>`);
    sheet.confirm = () => { closeSheet(); go(); };
  } else go();
};
ACTIONS.confirm = () => sheet.confirm();
ACTIONS.discard = () => {
  openSheet(() => `<div class="sheet-head"><h3>Discard this workout?</h3></div><p class="muted">Logged sets for ${esc(S.active.dayName)} will be lost.</p>
    <button class="btn danger block big" data-a="confirm">Discard</button>`);
  sheet.confirm = () => { S.active = null; saveActive(); stopTimer(); closeSheet(); render(); };
};

ACTIONS.profiles = () => {
  openSheet(() => `<div class="sheet-head"><h3 class="grow">Equipment profile</h3><button class="chip" data-a="new-profile">${icon('plus')} New</button></div>
    <div class="list">${S.profiles.map((p) => `<div class="li ${p.id === S.settings.activeProfile ? 'on' : ''}" style="padding:0">
      <button class="li grow" style="border:0" data-a="set-profile" data-id="${p.id}"><span class="ic">${icon(p.icon || 'dumbbell')}</span>
      <span class="grow"><div class="ellipsis" style="font-weight:650">${esc(p.name)}</div><div class="muted small ellipsis">${equipSummary(p)}</div></span>
      ${p.id === S.settings.activeProfile ? icon('check') : ''}</button>
      <button class="iconbtn" style="margin-right:12px" data-a="edit-profile" data-id="${p.id}" aria-label="Edit">${icon('pencil')}</button></div>`).join('')}</div>
    <p class="muted small" style="margin:12px 4px 0">Switching swaps any exercise you have not started yet for the closest match.</p>`);
};
function equipSummary(p) {
  const on = EQUIPMENT.filter((q) => p.equip[q.id]);
  return on.length ? (on.length > 4 ? `${on.slice(0, 4).map((q) => q.name).join(', ')} +${on.length - 4}` : on.map((q) => q.name).join(', ')) : 'Bodyweight only';
}
ACTIONS['set-profile'] = (el) => {
  S.settings.activeProfile = el.dataset.id; saveSettings();
  const before = S.active?.persisted ? S.active.exercises.map((e) => e.exId).join() : null;
  reresolve();
  if (S.active?.persisted) saveActive();
  closeSheet(); render();
  const after = S.active?.exercises.map((e) => e.exId).join();
  toast(before && before !== after ? `Switched to ${profile().name}: exercises swapped` : `Switched to ${profile().name}`);
};

// swap
ACTIONS.swap = (el) => {
  const en = findEntry(el.dataset.u);
  const slot = slotFor(en);
  const p = profile();
  const st = { remember: !en.adhoc };
  openSheet(() => {
    const list = slot ? E.candidates(slot, p, { includeVariants: true }) : [];
    const best = slot ? E.resolveSlot(slot, p, {}).ex : null;
    return `<div class="sheet-head"><h3 class="grow">Swap ${esc(ex(en.exId).name)}</h3></div>
    ${en.sets.some((s) => s.done) ? `<p class="muted small">Sets already logged. Swapping starts the new exercise fresh; logged sets stay under the old one.</p>` : ''}
    ${!en.adhoc ? `<button class="li card" style="padding:12px 14px;margin-bottom:12px" data-a="toggle-remember"><span class="grow"><b>Remember for “${esc(p.name)}”</b><div class="muted small">Use this choice every time with this equipment</div></span><span class="toggle ${st.remember ? 'on' : ''}"></span></button>` : ''}
    <div class="list">${list.map(({ ex: c, fallback }) => `<button class="li" data-a="swap-pick" data-id="${c.id}">${thumb(c, 'ex-thumb')}
      <span class="grow"><div style="font-weight:650">${esc(c.name)}</div><div class="muted small">${esc(eqLabel(c))}${c.variant ? ' · harder variation' : ''}${fallback ? ` · ${esc(PATTERNS[c.pattern].name)}` : ''}</div></span>
      ${c.id === en.exId ? icon('check') : c.id === best?.id ? '<span class="badge acc">Best</span>' : ''}</button>`).join('')}</div>
    <button class="btn block" style="margin-top:12px" data-a="add-ex-any">${icon('search')} Pick any exercise</button>`;
  });
  sheet.st = st;
  sheet.pick = (id) => {
    const e = ex(id);
    if (slot && !en.adhoc && st.remember) {
      S.overrides[p.id] = { ...(S.overrides[p.id] || {}) };
      if (E.resolveSlot(slot, p, {}).ex?.id === id) delete S.overrides[p.id][slot.id]; else S.overrides[p.id][slot.id] = id;
      saveOverrides();
    }
    const r = slot ? E.resolveSlot(slot, p, S.overrides) : null;
    const fresh = entryFrom(slot || { id: en.uid, pattern: e.pattern, role: 'acc', ...ROLES.acc }, e,
      { ideal: r?.ideal, swapped: r?.ideal && r.ideal.id !== id, overridden: true }, p, S.active.deload);
    const idx = S.active.exercises.indexOf(en);
    if (en.sets.some((s) => s.done)) S.active.exercises.splice(idx + 1, 0, { ...fresh, adhoc: en.adhoc || { pattern: e.pattern, role: en.role, sets: en.plannedSets, repMin: en.min, repMax: en.max } });
    else S.active.exercises[idx] = { ...fresh, uid: en.uid, adhoc: en.adhoc, note: en.note };
    touch(); closeSheet(); render();
  };
  sheet.anyPick = sheet.pick;
};
ACTIONS['toggle-remember'] = () => { sheet.st.remember = !sheet.st.remember; renderSheet(); };
ACTIONS['swap-pick'] = (el) => sheet.pick(el.dataset.id);
ACTIONS['apply-harder'] = (el) => {
  const en = findEntry(el.dataset.u); const slot = slotFor(en); const p = profile();
  if (slot && !en.adhoc) { S.overrides[p.id] = { ...(S.overrides[p.id] || {}), [slot.id]: en.harder }; saveOverrides(); }
  const r = slot ? E.resolveSlot(slot, p, S.overrides) : { ex: ex(en.harder) };
  const fresh = entryFrom(slot, ex(en.harder), { ...r, overridden: true }, p, S.active.deload);
  if (!en.sets.some((s) => s.done)) Object.assign(en, { ...fresh, uid: en.uid });
  else S.active.exercises.splice(S.active.exercises.indexOf(en) + 1, 0, fresh);
  touch(); render(); toast(`Progressed to ${ex(en.harder || fresh.exId).name}`);
};

// add exercise (to today) — searchable picker
function exercisePicker(title, onPick, { availableOnly = true } = {}) {
  const st = { q: '', avail: availableOnly };
  const list = () => {
    const p = profile();
    const q = st.q.toLowerCase();
    return E.allExercises().filter((e) => (!st.avail || E.isAvailable(e, p)) && (!q || e.name.toLowerCase().includes(q) || PATTERNS[e.pattern].name.toLowerCase().includes(q)))
      .sort((a, b) => a.pattern.localeCompare(b.pattern) || b.rank - a.rank)
      .map((e) => `<button class="li" data-a="pick-any" data-id="${e.id}">${thumb(e)}<span class="grow"><div style="font-weight:650">${esc(e.name)}</div>
        <div class="muted small">${esc(PATTERNS[e.pattern].name)} · ${esc(eqLabel(e))}</div></span></button>`).join('') || `<div class="empty">No matches</div>`;
  };
  openSheet(() => `<div class="sheet-head"><h3 class="grow">${esc(title)}</h3></div>
    <input class="input" type="search" placeholder="Search exercises or muscles" data-in="pick-q" value="${esc(st.q)}" autocomplete="off">
    <div class="seg" style="margin:10px 0"><button class="${st.avail ? 'on' : ''}" data-a="pick-avail" data-v="1">With my equipment</button><button class="${!st.avail ? 'on' : ''}" data-a="pick-avail" data-v="0">All</button></div>
    <div class="list" id="picklist">${list()}</div>`, { full: true });
  sheet.st = st; sheet.list = list; sheet.anyPick = onPick;
}
ACTIONS['pick-avail'] = (el) => { sheet.st.avail = el.dataset.v === '1'; renderSheet(); };
ACTIONS['pick-any'] = (el) => sheet.anyPick(el.dataset.id);
ACTIONS['add-ex-any'] = () => { const pick = sheet.anyPick; exercisePicker('Pick exercise', pick, { availableOnly: false }); };
ACTIONS['add-ex'] = () => exercisePicker('Add exercise', (id) => {
  const e = ex(id);
  const adhoc = { pattern: e.pattern, role: 'acc', ...ROLES.acc, name: undefined };
  const u = uid('e');
  const en = entryFrom({ id: u, ...adhoc }, e, null, profile(), S.active.deload);
  S.active.exercises.push({ ...en, uid: u, adhoc });
  touch(); closeSheet(); render();
  window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
});

// info sheet
ACTIONS.info = (el) => {
  const e = ex(el.dataset.id);
  const steps = e.img && INSTRUCTIONS[e.img];
  openSheet(() => `<div class="sheet-head"><h3 class="grow">${esc(e.name)}</h3></div>
    ${e.img ? `<img class="lib-img" src="img/ex/${e.img}.jpg" alt="">` : ''}
    <div class="cue">${esc(e.cue)}</div>
    <div class="tags"><span class="tag">${esc(PATTERNS[e.pattern].name)}</span><span class="tag">${esc(loadName[e.load])}</span>${e.equip.map((q) => `<span class="tag">${esc(eqName(q))}</span>`).join('')}${e.custom ? '<span class="tag">Custom</span>' : ''}</div>
    ${e.harder ? `<p class="muted small">Harder variation: ${esc(ex(e.harder)?.name)}</p>` : ''}
    ${steps ? `<h2>How to</h2><ol class="instr">${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
    ${historyMini(e)}
    ${e.custom ? `<button class="btn danger block" style="margin-top:16px" data-a="del-custom" data-id="${e.id}">${icon('trash-2')} Delete custom exercise</button>` : ''}`, { full: !!steps });
};
function historyMini(e) {
  const h = E.historyFor(e.id, S.sessions).slice(0, 3);
  if (!h.length) return '';
  return `<h2>Recent</h2><div class="card">${h.map(({ session, entry }) => `<div class="setline"><span>${fmtDate(session.date)}</span><b>${entry.sets.map((s) => `${E.fmtLoad(e, s.w)}×${s.r}`).join(', ')}</b></div>`).join('')}</div>`;
}
ACTIONS['del-custom'] = async (el) => { await deleteCustom(el.dataset.id); closeSheet(); refresh(); toast('Deleted'); };

// finish
ACTIONS.finish = async () => {
  const d = S.active;
  const exs = d.exercises.map((en) => ({
    exId: en.exId, slotId: en.slotId, role: en.role, stage: en.stage, plannedSets: en.plannedSets, min: en.min, max: en.max, note: en.note,
    sets: en.sets.filter((s) => s.done).map(({ w, r, rpe, pr }) => ({ w, r, rpe, pr, done: true })),
  })).filter((en) => en.sets.length);
  if (!exs.length) return toast('Tick off at least one set first');
  const p = profile();
  const sess = await addSession({
    date: d.startedAt || new Date().toISOString(), finishedAt: new Date().toISOString(), dayId: d.dayId, dayName: d.dayName,
    profileId: p.id, profileName: p.name, deload: d.deload, week: d.week, notes: d.notes, exercises: exs,
  });
  const idx = S.program.days.findIndex((x) => x.id === d.dayId);
  if (idx >= 0) { S.program.next = (idx + 1) % S.program.days.length; saveProgram(); }
  S.active = null; saveActive(); stopTimer(); ui.openNotes.clear();
  render();
  const prs = exs.reduce((a, e) => a + e.sets.filter((s) => s.pr).length, 0);
  const mins = Math.round((new Date(sess.finishedAt) - new Date(sess.date)) / 6e4);
  openSheet(() => `<div style="text-align:center;padding:8px 0 4px">
      <div style="width:64px;height:64px;border-radius:20px;background:var(--acc);color:var(--acc-ink);display:grid;place-items:center;margin:0 auto 12px">${icon('trophy')}</div>
      <h3 style="font-size:24px">Workout done</h3><p class="muted">${esc(sess.dayName)} · ${fmtDate(sess.date)}</p></div>
    <div class="tiles" style="margin:12px 0"><div class="tile"><b>${mins}</b><span>minutes</span></div><div class="tile"><b>${fmtKg(E.sessionVolume(sess)).replace(' kg', '')}</b><span>${E.sessionVolume(sess) >= 10000 ? 'volume' : 'kg volume'}</span></div><div class="tile acc"><b>${prs}</b><span>PRs</span></div></div>
    <p class="muted small" style="text-align:center">Next up: ${esc(S.program.days[S.program.next].name)}</p>
    <button class="btn primary block big" data-a="sheet-close">Nice</button>`);
};

// ---------- PROGRAM ----------
VIEWS.program = () => {
  const p = profile();
  const t = TEMPLATES[S.program.template];
  const w = weekNo();
  const deloadIn = S.settings.deloadOn ? (S.settings.deloadEvery - (w % S.settings.deloadEvery)) % S.settings.deloadEvery : null;
  return `
  <div class="topbar"><h1>Program</h1><button class="chip" data-a="library">${icon('search')} Library</button></div>
  <div class="seg">${Object.entries(TEMPLATES).map(([k, v]) => `<button class="${S.program.template === k ? 'on' : ''}" data-a="template" data-t="${k}">${v.name.replace('Push / Pull / Legs', 'PPL')}</button>`).join('')}</div>
  <p class="muted small" style="margin:10px 4px 0">${t ? `${t.name} · ${t.short} · ` : ''}Week ${w}${S.settings.deloadOn ? (deloadIn === 0 ? ' · deload week' : ` · deload in ${deloadIn} wk`) : ' · deloads off'}. Showing exercises for <b style="color:var(--text)">${esc(p.name)}</b>.</p>
  ${S.program.days.map((d, di) => {
    const res = E.resolveDay(d, p, S.overrides);
    return `<h2 class="row between"><span>${esc(d.name)}${di === S.program.next ? ' · next' : ''}</span>
      <button class="chip" style="min-height:30px" data-a="rename-day" data-d="${d.id}">${icon('pencil')}</button></h2>
    <div class="list">${res.map(({ slot, ex: e, ideal, swapped, overridden }) => {
      const [mn, mx] = e ? E.repRange(e, slot) : [slot.repMin, slot.repMax];
      return `<button class="li" data-a="slot" data-d="${d.id}" data-s="${slot.id}">${thumb(e)}
        <span class="grow"><div style="font-weight:650">${e ? esc(e.name) : `<span class="muted">No ${esc(PATTERNS[slot.pattern].name)} option</span>`}</div>
        <div class="muted small">${slot.sets} × ${mn}–${mx} · ${ROLES[slot.role]?.name || ''}</div>
        ${swapped ? `<div class="swapnote">${icon('arrow-left-right')}${overridden ? 'Your pick, replaces' : 'Replaces'} ${esc(ideal.name)}</div>` : ''}</span>
        ${icon('chevron-right', 'chev')}</button>`;
    }).join('')}
      <button class="li" style="color:var(--acc);font-weight:650" data-a="add-slot" data-d="${d.id}">${icon('plus')} Add exercise</button></div>`;
  }).join('')}
  <h2>Days</h2>
  <div class="row"><button class="btn grow" data-a="add-day">${icon('plus')} Add day</button><button class="btn grow" data-a="reset-program">${icon('rotate-ccw')} Reset</button></div>
  <h2>How progression works</h2>
  <div class="card small muted stack">
    <div><b style="color:var(--text)">Double progression.</b> Work in the rep range. When every set hits the top, the app suggests the next weight your equipment allows: next dumbbell, smallest plate pair, next kettlebell or machine step.</div>
    <div><b style="color:var(--text)">No heavier weight?</b> It moves you through extra reps, a 3-second tempo, then pauses, then offers a harder variation (e.g. push-up → deficit → archer → one-arm).</div>
    <div><b style="color:var(--text)">History per variation.</b> Each exercise keeps its own history and PRs, so swapping equipment never mixes numbers.</div>
  </div>`;
};
ACTIONS.template = (el) => {
  const k = el.dataset.t;
  if (k === S.program.template) return;
  openSheet(() => `<div class="sheet-head"><h3>Switch to ${esc(TEMPLATES[k].name)}?</h3></div>
    <p class="muted">Your days and exercise edits are replaced by the ${esc(TEMPLATES[k].short)} template. Logged history and PRs stay.</p>
    <button class="btn primary block big" data-a="confirm">Switch program</button>`);
  sheet.confirm = () => {
    S.program = buildProgram(k); S.settings.perWeek = TEMPLATES[k].perWeek; saveSettings(); saveProgram();
    if (S.active && !hasDone(S.active)) { S.active = null; saveActive(); }
    closeSheet(); render();
  };
};
ACTIONS['reset-program'] = () => {
  openSheet(() => `<div class="sheet-head"><h3>Reset program?</h3></div><p class="muted">Restores the ${esc(TEMPLATES[S.program.template]?.name || '')} template and clears exercise picks. History stays.</p>
    <button class="btn danger block big" data-a="confirm">Reset</button>`);
  sheet.confirm = () => { S.program = buildProgram(S.program.template || 'ul4'); S.overrides = {}; saveProgram(); saveOverrides(); closeSheet(); render(); };
};
ACTIONS['add-day'] = () => {
  S.program.days.push({ id: uid('d'), name: `Day ${S.program.days.length + 1}`, slots: [] }); saveProgram(); render();
};
ACTIONS['rename-day'] = (el) => {
  const d = S.program.days.find((x) => x.id === el.dataset.d);
  openSheet(() => `<div class="sheet-head"><h3 class="grow">Edit day</h3></div>
    <label class="field"><span>Name</span><input class="input" value="${esc(d.name)}" data-ch="day-name" data-d="${d.id}"></label>
    <div class="row" style="margin-top:16px"><button class="btn grow" data-a="move-day" data-d="${d.id}" data-m="-1">Move up</button><button class="btn grow" data-a="move-day" data-d="${d.id}" data-m="1">Move down</button></div>
    ${S.program.days.length > 1 ? `<button class="btn danger block" style="margin-top:10px" data-a="del-day" data-d="${d.id}">${icon('trash-2')} Delete day</button>` : ''}
    <button class="btn primary block" style="margin-top:10px" data-a="sheet-close">Done</button>`);
};
ACTIONS['move-day'] = (el) => {
  const a = S.program.days; const i = a.findIndex((x) => x.id === el.dataset.d); const j = i + +el.dataset.m;
  if (j < 0 || j >= a.length) return;
  [a[i], a[j]] = [a[j], a[i]]; saveProgram(); refresh();
};
ACTIONS['del-day'] = (el) => {
  S.program.days = S.program.days.filter((x) => x.id !== el.dataset.d);
  S.program.next %= S.program.days.length; saveProgram(); closeSheet(); render();
};
ACTIONS['add-slot'] = (el) => {
  const d = S.program.days.find((x) => x.id === el.dataset.d);
  openSheet(() => `<div class="sheet-head"><h3 class="grow">Add to ${esc(d.name)}</h3></div>
    <p class="muted small" style="margin-top:0">Pick a movement. The app chooses the best exercise for each equipment profile.</p>
    <div class="list">${Object.entries(PATTERNS).map(([k, v]) => `<button class="li" data-a="add-slot-pat" data-p="${k}"><span class="grow">${esc(v.name)}</span><span class="muted small ellipsis" style="max-width:50%">${esc(E.resolveSlot({ id: 'x', pattern: k }, profile(), {}).ex?.name || '')}</span></button>`).join('')}</div>`, { full: true });
  sheet.day = d;
};
ACTIONS['add-slot-pat'] = (el) => {
  const k = el.dataset.p; const role = ['hpush', 'vpull', 'hpull', 'squat', 'hinge_heavy', 'vpush'].includes(k) ? 'sec' : 'acc';
  sheet.day.slots.push({ id: uid('s'), pattern: k, role, prefer: [], ...ROLES[role], name: undefined });
  saveProgram(); closeSheet(); render();
};
ACTIONS.slot = (el) => {
  const d = S.program.days.find((x) => x.id === el.dataset.d);
  const slot = d.slots.find((x) => x.id === el.dataset.s);
  const p = profile();
  openSheet(() => {
    const r = E.resolveSlot(slot, p, S.overrides);
    const e = r.ex;
    const [mn, mx] = e ? E.repRange(e, slot) : [slot.repMin, slot.repMax];
    return `<div class="sheet-head"><h3 class="grow">${esc(PATTERNS[slot.pattern].name)}</h3><span class="badge">${esc(d.name)}</span></div>
    <button class="li card" style="padding:12px" data-a="slot-change">${thumb(e)}<span class="grow"><div style="font-weight:650">${esc(e?.name || 'Nothing available')}</div>
      <div class="muted small">${r.overridden ? `Your pick for ${esc(p.name)}` : `Auto-picked for ${esc(p.name)}`}</div></span><span class="chip soft">Change</span></button>
    ${r.overridden ? `<button class="btn ghost block" data-a="slot-auto">Go back to auto-pick</button>` : ''}
    <div class="list" style="margin-top:12px">
      ${miniRow('Sets', slot.sets, 'sets')}
      ${miniRow('Min reps', mn, 'repMin')}
      ${miniRow('Max reps', mx, 'repMax')}
      ${miniRow('Rest', fmtTime(slot.rest ?? restFor(slot.role)), 'rest')}
    </div>
    <h2>Role</h2>
    <div class="seg">${Object.entries(ROLES).map(([k, v]) => `<button class="${slot.role === k ? 'on' : ''}" data-a="slot-role" data-r="${k}">${v.name}</button>`).join('')}</div>
    <div class="row" style="margin-top:16px"><button class="btn grow" data-a="slot-move" data-m="-1">Move up</button><button class="btn grow" data-a="slot-move" data-m="1">Move down</button></div>
    <button class="btn danger block" style="margin-top:10px" data-a="slot-del">${icon('trash-2')} Remove from day</button>`;
  });
  sheet.slot = slot; sheet.day = d;
};
const miniRow = (label, val, key) => `<div class="li"><span class="grow">${label}</span><div class="mini-step">
  <button data-a="slot-step" data-k="${key}" data-d="-1">${icon('minus')}</button><b>${val}</b><button data-a="slot-step" data-k="${key}" data-d="1">${icon('plus')}</button></div></div>`;
ACTIONS['slot-step'] = (el) => {
  const { slot } = sheet; const k = el.dataset.k; const d = +el.dataset.d;
  const e = E.resolveSlot(slot, profile(), S.overrides).ex;
  if (k === 'repMin' || k === 'repMax') {
    if (!slot.repsLocked && e?.reps) { [slot.repMin, slot.repMax] = e.reps; }
    slot.repsLocked = true;
    slot[k] = Math.max(1, slot[k] + d);
    if (slot.repMin > slot.repMax) slot[k === 'repMin' ? 'repMax' : 'repMin'] = slot[k];
  } else if (k === 'rest') slot.rest = Math.max(15, (slot.rest ?? restFor(slot.role)) + d * 15);
  else slot.sets = Math.max(1, Math.min(10, slot.sets + d));
  saveProgram(); refresh();
};
ACTIONS['slot-role'] = (el) => { sheet.slot.role = el.dataset.r; delete sheet.slot.rest; saveProgram(); refresh(); };
ACTIONS['slot-move'] = (el) => {
  const a = sheet.day.slots; const i = a.indexOf(sheet.slot); const j = i + +el.dataset.m;
  if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; saveProgram(); refresh();
};
ACTIONS['slot-del'] = () => { sheet.day.slots = sheet.day.slots.filter((s) => s !== sheet.slot); saveProgram(); closeSheet(); render(); };
ACTIONS['slot-auto'] = () => { const p = profile(); if (S.overrides[p.id]) delete S.overrides[p.id][sheet.slot.id]; saveOverrides(); refresh(); };
ACTIONS['slot-change'] = () => {
  const { slot, day } = sheet; const p = profile();
  const back = () => ACTIONS.slot({ dataset: { d: day.id, s: slot.id } });
  openSheet(() => {
    const cur = E.resolveSlot(slot, p, S.overrides).ex;
    return `<div class="sheet-head"><h3 class="grow">Choose for ${esc(p.name)}</h3></div>
    <div class="list">${E.candidates(slot, p, { includeVariants: true }).map(({ ex: c, fallback }) => `<button class="li" data-a="slot-pick" data-id="${c.id}">${thumb(c)}
      <span class="grow"><div style="font-weight:650">${esc(c.name)}</div><div class="muted small">${esc(eqLabel(c))}${c.variant ? ' · harder variation' : ''}${fallback ? ` · ${esc(PATTERNS[c.pattern].name)}` : ''}</div></span>${c.id === cur?.id ? icon('check') : ''}</button>`).join('')}</div>
    <button class="btn block" style="margin-top:12px" data-a="add-ex-any">${icon('search')} Pick any exercise</button>`;
  }, { full: true });
  const pick = (id) => {
    S.overrides[p.id] = { ...(S.overrides[p.id] || {}) };
    if (E.resolveSlot(slot, p, {}).ex?.id === id) delete S.overrides[p.id][slot.id]; else S.overrides[p.id][slot.id] = id;
    saveOverrides(); render(); back();
  };
  sheet.pick = pick; sheet.anyPick = pick;
};
ACTIONS['slot-pick'] = (el) => sheet.pick(el.dataset.id);

// library
ACTIONS.library = () => {
  exercisePicker('Exercise library', (id) => ACTIONS.info({ dataset: { id } }), { availableOnly: false });
  const base = sheet.fn;
  sheet.fn = () => base() + `<button class="btn primary block" style="margin-top:14px" data-a="custom-new">${icon('plus')} Add your own exercise</button>`;
  renderSheet();
};
ACTIONS['custom-new'] = () => {
  const st = { name: '', pattern: 'hpush', load: 'db', equip: new Set(['db']), cue: '' };
  openSheet(() => `<div class="sheet-head"><h3 class="grow">New exercise</h3></div>
    <label class="field"><span>Name</span><input class="input" data-in="cx" data-k="name" value="${esc(st.name)}" placeholder="e.g. Landmine Press"></label>
    <label class="field"><span>Movement pattern (used for substitution)</span><select class="input" data-ch="cx" data-k="pattern">${Object.entries(PATTERNS).map(([k, v]) => `<option value="${k}" ${st.pattern === k ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label>
    <label class="field"><span>Loaded with</span><select class="input" data-ch="cx" data-k="load">${Object.entries(loadName).map(([k, v]) => `<option value="${k}" ${st.load === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <div class="field"><span>Equipment needed</span><div class="chips">${EQUIPMENT.map((q) => `<button class="chip ${st.equip.has(q.id) ? 'on' : ''}" data-a="cx-eq" data-id="${q.id}">${esc(q.name)}</button>`).join('')}</div></div>
    <label class="field"><span>Form cue</span><textarea class="input" data-in="cx" data-k="cue" placeholder="One line you want to see mid-set">${esc(st.cue)}</textarea></label>
    <button class="btn primary block big" style="margin-top:16px" data-a="cx-save">Save exercise</button>`, { full: true });
  sheet.cx = st;
};
ACTIONS['cx-eq'] = (el) => { const s = sheet.cx.equip; s.has(el.dataset.id) ? s.delete(el.dataset.id) : s.add(el.dataset.id); renderSheet(); };
ACTIONS['cx-save'] = async () => {
  const st = sheet.cx;
  if (!st.name.trim()) return toast('Give it a name');
  await saveCustom({ id: uid('c_'), name: st.name.trim(), pattern: st.pattern, load: st.load, equip: [...st.equip], rank: 89, img: null, cue: st.cue.trim() || 'Custom exercise.', custom: true });
  closeSheet(); refresh(); toast('Exercise added. Pick it in any slot or today.');
};

// ---------- PROGRESS ----------
VIEWS.progress = () => {
  const ws = E.weeklyStats(S.sessions, S.settings.perWeek);
  const exIds = [...new Set([...S.sessions].reverse().flatMap((s) => s.exercises.map((e) => e.exId)))].filter((id) => ex(id));
  if (!ui.progEx || !exIds.includes(ui.progEx)) ui.progEx = exIds[0] || null;
  const e = ex(ui.progEx);
  const loadless = E.isLoadless(e);
  const prs = prList(exIds);
  const lastBW = S.bw[S.bw.length - 1];
  return `
  <div class="topbar"><h1>Progress</h1></div>
  <h2 style="margin-top:8px">This week</h2>
  <div class="tiles">
    <div class="tile ${ws.sessions >= S.settings.perWeek ? 'acc' : ''}"><b>${ws.sessions}<span style="font-size:15px;color:var(--muted)">/${S.settings.perWeek}</span></b><span>sessions</span></div>
    <div class="tile"><b>${ws.volume >= 10000 ? (ws.volume / 1000).toFixed(1) : Math.round(ws.volume)}</b><span>${ws.volume >= 10000 ? 'tonnes' : 'kg'} volume</span></div>
    <div class="tile ${ws.streak ? 'acc' : ''}"><b>${ws.streak}</b><span>week streak ${ws.streak ? '🔥' : ''}</span></div>
  </div>
  <h2>Exercise</h2>
  ${e ? `<div class="card">
    <select class="input" data-ch="prog-ex">${exIds.map((id) => `<option value="${id}" ${id === ui.progEx ? 'selected' : ''}>${esc(ex(id).name)}</option>`).join('')}</select>
    <div class="seg" style="margin-top:10px">${(loadless ? [['e1rm', 'Best reps'], ['vol', 'Total reps']] : [['e1rm', 'Est. 1RM'], ['top', 'Top set'], ['vol', 'Volume']]).map(([k, l]) => `<button class="${ui.progMetric === k ? 'on' : ''}" data-a="prog-metric" data-m="${k}">${l}</button>`).join('')}</div>
    <div class="chartbox"><canvas id="ch-ex"></canvas></div>
  </div>` : `<div class="card empty">${icon('trending-up')}<div>Finish a workout to see charts here.</div></div>`}
  <h2>Personal records</h2>
  ${prs.length ? `<div class="list">${prs.map((r) => `<button class="li" data-a="info" data-id="${r.e.id}"><span class="ic" style="background:var(--acc-soft);color:var(--acc)">${icon('trophy')}</span>
    <span class="grow"><div class="ellipsis" style="font-weight:650">${esc(r.e.name)}</div><div class="muted small">${r.text}</div></span><span class="muted small">${fmtDate(r.date, { day: 'numeric', month: 'short' })}</span></button>`).join('')}</div>`
    : `<div class="card empty">${icon('trophy')}<div>PRs appear after your second session of an exercise.</div></div>`}
  <h2 class="row between"><span>Bodyweight</span></h2>
  <div class="card">
    <div class="row between"><div><div style="font-size:28px;font-weight:750" class="num">${lastBW ? lastBW.kg : '–'}<span class="muted" style="font-size:15px"> kg</span></div>
      <div class="muted small">${lastBW ? `Logged ${fmtDate(lastBW.date)}${bwTrendText()}` : 'No entries yet'}</div></div>
      <button class="btn primary" data-a="bw-log">${icon('scale')} Log</button></div>
    ${S.bw.length > 1 ? `<div class="chartbox"><canvas id="ch-bw"></canvas></div>` : ''}
    ${S.bw.length ? `<details style="margin-top:10px"><summary class="muted small">Entries</summary>${[...S.bw].reverse().slice(0, 30).map((b) => `<div class="setline"><span>${fmtDate(b.date)}</span><span><b>${b.kg} kg</b> <button class="chip" style="min-height:28px;margin-left:8px" data-a="bw-del" data-id="${b.id}">${icon('x')}</button></span></div>`).join('')}</details>` : ''}
  </div>`;
};
function prList(exIds) {
  const out = [];
  for (const id of exIds) {
    const e = ex(id); const h = E.historyFor(id, S.sessions);
    let best = null;
    for (const { session, entry } of h) for (const s of entry.sets) {
      const score = E.isLoadless(e) ? s.w * 1000 + s.r : E.e1rm(s.w, s.r);
      if (!best || score > best.score) best = { score, s, date: session.date };
    }
    if (!best) continue;
    const text = E.isLoadless(e) ? `${E.fmtLoad(e, best.s.w)} × ${best.s.r} reps` : `${E.fmtNum(best.s.w)} kg × ${best.s.r} · e1RM ${Math.round(best.score)} kg`;
    out.push({ e, text, date: best.date });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
function bwTrendText() {
  if (S.bw.length < 2) return '';
  const recent = S.bw.slice(-7); const prev = S.bw.slice(-14, -7);
  if (!prev.length) return '';
  const avg = (a) => a.reduce((x, b) => x + b.kg, 0) / a.length;
  const d = avg(recent) - avg(prev);
  return ` · trend ${d >= 0 ? '+' : ''}${d.toFixed(1)} kg`;
}
ACTIONS['prog-metric'] = (el) => { ui.progMetric = el.dataset.m; render(); };
ACTIONS['bw-log'] = () => {
  const last = S.bw[S.bw.length - 1];
  openKeypad({ title: 'Bodyweight', value: last?.kg || '', unit: 'kg', onOk: async (v) => {
    await addBW({ date: new Date().toISOString(), kg: Math.round(v * 10) / 10 }); render(); toast('Logged');
  } });
};
ACTIONS['bw-del'] = async (el) => { await deleteBW(+el.dataset.id); render(); };

let charts = [];
function drawCharts() {
  charts.forEach((c) => c.destroy()); charts = [];
  const Chart = window.Chart;
  if (!Chart) return;
  Chart.defaults.color = '#8b929b';
  Chart.defaults.font.family = '-apple-system, system-ui, sans-serif';
  const grid = { color: 'rgba(255,255,255,0.06)' };
  const base = (extra = {}) => ({
    responsive: true, maintainAspectRatio: false, animation: false,
    plugins: { legend: { display: false }, tooltip: { intersect: false, mode: 'index' } },
    scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 6, maxRotation: 0 } }, y: { grid, ticks: { maxTicksLimit: 5 } } },
    ...extra,
  });
  const c1 = $('#ch-ex');
  if (c1 && ui.progEx) {
    const e = ex(ui.progEx);
    const h = E.historyFor(ui.progEx, S.sessions).reverse();
    const pts = h.map(({ session, entry }) => {
      const sets = entry.sets.filter((s) => s.done);
      let v;
      if (E.isLoadless(e)) v = ui.progMetric === 'vol' ? sets.reduce((a, s) => a + s.r, 0) : Math.max(...sets.map((s) => s.r));
      else if (ui.progMetric === 'top') v = Math.max(...sets.map((s) => s.w));
      else if (ui.progMetric === 'vol') v = sets.reduce((a, s) => a + s.w * s.r, 0);
      else v = Math.max(...sets.map((s) => E.e1rm(s.w, s.r)));
      return { x: fmtDate(session.date, { day: 'numeric', month: 'short' }), y: Math.round(v * 10) / 10 };
    });
    charts.push(new Chart(c1, {
      type: 'line',
      data: { labels: pts.map((p) => p.x), datasets: [{ data: pts.map((p) => p.y), borderColor: '#c8f04a', backgroundColor: 'rgba(200,240,74,0.12)', fill: true, tension: 0.3, pointRadius: 3, pointBackgroundColor: '#c8f04a', borderWidth: 2.5 }] },
      options: base(),
    }));
  }
  const c2 = $('#ch-bw');
  if (c2) {
    const pts = S.bw.map((b) => b.kg);
    const avg = pts.map((_, i) => { const w = pts.slice(Math.max(0, i - 6), i + 1); return Math.round((w.reduce((a, b) => a + b, 0) / w.length) * 10) / 10; });
    charts.push(new Chart(c2, {
      type: 'line',
      data: { labels: S.bw.map((b) => fmtDate(b.date, { day: 'numeric', month: 'short' })), datasets: [
        { data: pts, borderColor: 'transparent', pointBackgroundColor: '#5d636b', pointRadius: 3, showLine: false },
        { data: avg, borderColor: '#c8f04a', pointRadius: 0, tension: 0.35, borderWidth: 2.5 },
      ] },
      options: base(),
    }));
  }
}

// ---------- HISTORY ----------
VIEWS.history = () => {
  const list = [...S.sessions].reverse();
  let lastMonth = '';
  return `<div class="topbar"><h1>History</h1><span class="muted small">${list.length} workouts</span></div>
  ${list.length ? list.map((s) => {
    const m = fmtDate(s.date, { month: 'long', year: 'numeric' });
    const head = m !== lastMonth ? `<h2>${m}</h2>` : ''; lastMonth = m;
    const sets = s.exercises.reduce((a, e) => a + e.sets.length, 0);
    const prs = s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.pr).length, 0);
    return `${head}<button class="li card" style="margin-top:8px" data-a="session" data-id="${s.id}">
      <div style="text-align:center;min-width:42px"><div class="hist-day">${fmtDate(s.date, { weekday: 'short' })}</div><div style="font-size:22px;font-weight:750">${new Date(s.date).getDate()}</div></div>
      <span class="grow"><div style="font-weight:650">${esc(s.dayName)}${s.deload ? ' <span class="badge">Deload</span>' : ''}</div>
      <div class="muted small">${s.exercises.length} exercises · ${sets} sets · ${fmtKg(E.sessionVolume(s))}${prs ? ` · <span style="color:var(--acc)">${prs} PR${prs > 1 ? 's' : ''}</span>` : ''}</div>
      <div class="muted small ellipsis">${esc(s.profileName || '')}</div></span>${icon('chevron-right', 'chev')}</button>`;
  }).join('') : `<div class="card empty">${icon('history')}<div>No workouts yet. Your finished sessions show up here.</div></div>`}`;
};
ACTIONS.session = (el) => {
  const s = S.sessions.find((x) => x.id === +el.dataset.id);
  ui.confirmDel = null;
  openSheet(() => {
    const mins = s.finishedAt ? Math.round((new Date(s.finishedAt) - new Date(s.date)) / 6e4) : null;
    return `<div class="sheet-head"><h3 class="grow">${esc(s.dayName)}</h3><span class="badge">Week ${s.week || '–'}</span></div>
    <p class="muted small" style="margin-top:-8px">${fmtDate(s.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}${mins ? ` · ${mins} min` : ''} · ${esc(s.profileName || '')}</p>
    ${s.notes ? `<div class="cue">${esc(s.notes)}</div>` : ''}
    ${s.exercises.map((en) => { const e = ex(en.exId); return `<div class="card" style="margin-top:10px"><div style="font-weight:650;margin-bottom:4px">${esc(e?.name || en.exId)}</div>
      ${en.sets.map((x, i) => `<div class="setline"><span>Set ${i + 1}${x.pr ? ' <span class="prtag">PR</span>' : ''}</span><b>${E.fmtLoad(e, x.w)}${E.unitFor(e) ? ' kg' : ''} × ${x.r}${x.rpe ? ` @${x.rpe}` : ''}</b></div>`).join('')}
      ${en.note ? `<div class="muted small" style="margin-top:6px">${esc(en.note)}</div>` : ''}</div>`; }).join('')}
    <button class="btn danger block" style="margin-top:16px" data-a="session-del" data-id="${s.id}">${icon('trash-2')} ${ui.confirmDel === s.id ? 'Tap again to delete' : 'Delete workout'}</button>`;
  }, { full: true });
};
ACTIONS['session-del'] = async (el) => {
  const id = +el.dataset.id;
  if (ui.confirmDel !== id) { ui.confirmDel = id; renderSheet(); return; }
  await deleteSession(id); closeSheet(); render(); toast('Workout deleted');
};

// ---------- SETTINGS ----------
VIEWS.settings = () => `
  <div class="topbar"><h1>Settings</h1></div>
  <h2 class="row between" style="margin-top:8px"><span>Equipment profiles</span></h2>
  <div class="list">${S.profiles.map((p) => `<button class="li ${p.id === S.settings.activeProfile ? 'on' : ''}" data-a="edit-profile" data-id="${p.id}"><span class="ic">${icon(p.icon || 'dumbbell')}</span>
    <span class="grow"><div class="ellipsis" style="font-weight:650">${esc(p.name)}</div><div class="muted small ellipsis">${equipSummary(p)}</div></span>${icon('chevron-right', 'chev')}</button>`).join('')}
    <button class="li" style="color:var(--acc);font-weight:650" data-a="new-profile">${icon('plus')} New profile</button></div>
  <h2>Training</h2>
  <div class="list">
    <div class="li"><span class="grow">Sessions per week<div class="muted small">For the weekly target and streak</div></span>${mini('perWeek', S.settings.perWeek)}</div>
    <label class="li"><span class="grow">Program start<div class="muted small">Week ${weekNo()} today</div></span><input type="date" class="input" style="width:auto;min-height:40px" value="${S.settings.programStart}" data-ch="set-start"></label>
    <button class="li" data-a="toggle-set" data-k="deloadOn"><span class="grow">Planned deload</span><span class="toggle ${S.settings.deloadOn ? 'on' : ''}"></span></button>
    ${S.settings.deloadOn ? `<div class="li"><span class="grow">Deload every</span><div class="seg" style="width:150px">${[5, 6].map((n) => `<button class="${S.settings.deloadEvery === n ? 'on' : ''}" data-a="deload-every" data-n="${n}">${n} wk</button>`).join('')}</div></div>` : ''}
  </div>
  <h2>Rest timer</h2>
  <div class="list">
    <div class="li"><span class="grow">Main lifts</span>${mini('restMain', fmtTime(S.settings.restMain))}</div>
    <div class="li"><span class="grow">Secondary</span>${mini('restSec', fmtTime(S.settings.restSec))}</div>
    <div class="li"><span class="grow">Accessories</span>${mini('restAcc', fmtTime(S.settings.restAcc))}</div>
    <button class="li" data-a="toggle-set" data-k="sound"><span class="grow">Sound when rest ends<div class="muted small">Plays while the app is open. iPhone does not allow web apps to vibrate.</div></span><span class="toggle ${S.settings.sound ? 'on' : ''}"></span></button>
  </div>
  <h2>Backup</h2>
  <div class="list">
    <button class="li" data-a="export"><span class="ic">${icon('upload')}</span><span class="grow">Export data<div class="muted small">Save a JSON backup to Files</div></span></button>
    <label class="li"><span class="ic">${icon('download')}</span><span class="grow">Import data<div class="muted small">Restore from a JSON backup (replaces current data)</div></span><input type="file" accept="application/json,.json" hidden data-ch="import"></label>
    <button class="li" data-a="wipe" style="color:var(--danger)"><span class="ic">${icon('trash-2')}</span><span class="grow">${ui.confirmDel === 'wipe' ? 'Tap again to erase everything' : 'Erase all data'}</span></button>
  </div>
  <p class="muted small" style="margin:16px 4px">Everything is stored on this phone only. ${S.sessions.length} workouts saved. Export a backup now and then.</p>
  <h2>About</h2>
  <div class="card small muted">Strength · offline PWA. Exercise images and instructions: free-exercise-db (public domain). Built with Dexie.js, Chart.js and Lucide icons.</div>`;
const mini = (k, v) => `<div class="mini-step"><button data-a="set-step" data-k="${k}" data-d="-1">${icon('minus')}</button><b>${v}</b><button data-a="set-step" data-k="${k}" data-d="1">${icon('plus')}</button></div>`;
ACTIONS['set-step'] = (el) => {
  const k = el.dataset.k; const d = +el.dataset.d;
  if (k === 'perWeek') S.settings.perWeek = Math.max(1, Math.min(7, S.settings.perWeek + d));
  else S.settings[k] = Math.max(15, S.settings[k] + d * 15);
  saveSettings(); render();
};
ACTIONS['toggle-set'] = (el) => { S.settings[el.dataset.k] = !S.settings[el.dataset.k]; saveSettings(); render(); };
ACTIONS['deload-every'] = (el) => { S.settings.deloadEvery = +el.dataset.n; saveSettings(); render(); };
ACTIONS.export = async () => {
  const json = exportJSON();
  const name = `strength-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([json], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Strength backup' }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};
ACTIONS.wipe = async () => {
  if (ui.confirmDel !== 'wipe') { ui.confirmDel = 'wipe'; render(); return; }
  ui.confirmDel = null; await wipeAll(); stopTimer(); render(); toast('All data erased');
};

// profile editor
const DB_CHOICES = [1, 2, 2.5, 4, 5, 6, 7.5, 8, 10, 12, 12.5, 14, 15, 16, 17.5, 18, 20, 22, 22.5, 24, 25, 26, 27.5, 28, 30, 32, 32.5, 34, 35, 36, 37.5, 40, 42.5, 45, 47.5, 50, 55, 60];
const KB_CHOICES = [4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40, 44, 48];
const PLATE_CHOICES = [25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, 0.5];
const EQ_GROUPS = [['Free weights', ['db', 'bb', 'kb', 'band', 'vest']], ['Stations', ['bench', 'incline', 'rack', 'pullup', 'dip', 'cable']], ['Machines', EQUIPMENT.filter((q) => q.group === 'Machines').map((q) => q.id)]];
ACTIONS['new-profile'] = () => {
  const src = profile();
  const p = { ...structuredClone(src), id: uid('p_'), name: 'New profile', icon: 'dumbbell' };
  S.profiles.push(p); saveProfiles();
  ACTIONS['edit-profile']({ dataset: { id: p.id } });
};
ACTIONS['edit-profile'] = (el) => {
  const p = S.profiles.find((x) => x.id === el.dataset.id);
  openSheet(() => {
    const chips = (field, choices, fmt = (v) => `${v}`) => `<div class="chips">${[...new Set([...choices, ...(p[field] || [])])].sort((a, b) => a - b).map((v) => `<button class="chip ${p[field]?.includes(v) ? 'on' : ''}" data-a="pf-chip" data-f="${field}" data-v="${v}">${fmt(v)}</button>`).join('')}</div>`;
    const anyMachine = p.equip.cable || EQUIPMENT.some((q) => q.group === 'Machines' && p.equip[q.id]);
    return `<div class="sheet-head"><h3 class="grow">Edit profile</h3>${p.id === S.settings.activeProfile ? '<span class="badge acc">Active</span>' : ''}</div>
    <label class="field"><span>Name</span><input class="input" value="${esc(p.name)}" data-ch="pf-name"></label>
    <div class="field"><span>Icon</span><div class="chips">${['building-2', 'house', 'plane', 'dumbbell', 'zap'].map((i) => `<button class="chip ${p.icon === i ? 'on' : ''}" style="min-width:52px;justify-content:center;min-height:44px" data-a="pf-icon" data-i="${i}">${icon(i)}</button>`).join('')}</div></div>
    ${EQ_GROUPS.map(([g, ids]) => `<h2>${g}</h2><div class="list">${ids.map((id) => { const q = EQUIPMENT.find((x) => x.id === id); return `<button class="li" data-a="pf-eq" data-id="${id}"><span class="grow">${esc(q.name)}${q.hint ? `<div class="muted small">${esc(q.hint)}</div>` : ''}</span><span class="toggle ${p.equip[id] ? 'on' : ''}"></span></button>`; }).join('')}</div>`).join('')}
    ${p.equip.db ? `<h2>Dumbbells you have (kg)</h2>${chips('dbWeights', DB_CHOICES)}<button class="chip" style="margin-top:8px" data-a="pf-add" data-f="dbWeights">${icon('plus')} Other weight</button>` : ''}
    ${p.equip.kb ? `<h2>Kettlebells you have (kg)</h2>${chips('kbWeights', KB_CHOICES)}<button class="chip" style="margin-top:8px" data-a="pf-add" data-f="kbWeights">${icon('plus')} Other weight</button>` : ''}
    ${p.equip.bb ? `<h2>Barbell</h2><div class="list"><div class="li"><span class="grow">Bar weight</span><div class="mini-step"><button data-a="pf-bar" data-d="-2.5">${icon('minus')}</button><b>${p.bar} kg</b><button data-a="pf-bar" data-d="2.5">${icon('plus')}</button></div></div></div>
      <div class="field"><span>Plates (pairs, kg) · smallest jump ${E.fmtNum(2 * Math.min(...(p.plates.length ? p.plates : [1.25])))} kg</span>${chips('plates', PLATE_CHOICES)}</div>` : ''}
    ${anyMachine ? `<h2>Machine & cable weight step</h2><div class="seg">${[1, 2.5, 5].map((v) => `<button class="${p.machineStep === v ? 'on' : ''}" data-a="pf-step" data-v="${v}">${v} kg</button>`).join('')}</div>` : ''}
    ${p.equip.band ? `<h2>Band tensions you have</h2>${chips('bands', [1, 2, 3, 4, 5], (v) => E.BAND_LABELS[v])}` : ''}
    <div style="margin-top:22px" class="stack">
      ${p.id !== S.settings.activeProfile ? `<button class="btn primary block big" data-a="set-profile" data-id="${p.id}">Use this profile</button>` : '<button class="btn primary block big" data-a="pf-done">Done</button>'}
      ${S.profiles.length > 1 ? `<button class="btn danger block" data-a="pf-del">${icon('trash-2')} ${ui.confirmDel === p.id ? 'Tap again to delete' : 'Delete profile'}</button>` : ''}
    </div>`;
  }, { full: true });
  sheet.p = p; ui.confirmDel = null;
};
const pfSave = () => { saveProfiles(); reresolve(); if (S.active?.persisted) saveActive(); refresh(); };
ACTIONS['pf-eq'] = (el) => { const p = sheet.p; p.equip = { ...p.equip, [el.dataset.id]: !p.equip[el.dataset.id] }; if (!p.equip[el.dataset.id]) delete p.equip[el.dataset.id]; pfSave(); };
ACTIONS['pf-icon'] = (el) => { sheet.p.icon = el.dataset.i; pfSave(); };
ACTIONS['pf-chip'] = (el) => {
  const p = sheet.p; const f = el.dataset.f; const v = +el.dataset.v;
  p[f] = p[f]?.includes(v) ? p[f].filter((x) => x !== v) : [...(p[f] || []), v].sort((a, b) => a - b); pfSave();
};
ACTIONS['pf-add'] = (el) => {
  const p = sheet.p; const f = el.dataset.f; const back = () => ACTIONS['edit-profile']({ dataset: { id: p.id } });
  openKeypad({ title: 'Add weight', value: '', unit: 'kg', onOk: (v) => { p[f] = [...new Set([...(p[f] || []), v])].sort((a, b) => a - b); saveProfiles(); back(); } });
};
ACTIONS['pf-bar'] = (el) => { sheet.p.bar = Math.max(0, sheet.p.bar + +el.dataset.d); pfSave(); };
ACTIONS['pf-step'] = (el) => { sheet.p.machineStep = +el.dataset.v; pfSave(); };
ACTIONS['pf-done'] = () => { closeSheet(); render(); };
ACTIONS['pf-del'] = () => {
  const p = sheet.p;
  if (ui.confirmDel !== p.id) { ui.confirmDel = p.id; renderSheet(); return; }
  S.profiles = S.profiles.filter((x) => x.id !== p.id); delete S.overrides[p.id];
  if (S.settings.activeProfile === p.id) { S.settings.activeProfile = S.profiles[0].id; saveSettings(); reresolve(); }
  saveProfiles(); saveOverrides(); closeSheet(); render();
};

// ---------- input / change events ----------
document.addEventListener('input', (ev) => {
  const el = ev.target.closest('[data-in]'); if (!el) return;
  const k = el.dataset.in;
  if (k === 'session-note') { S.active.notes = el.value; touch(); }
  else if (k === 'ex-note') { const en = findEntry(el.dataset.u); if (en) { en.note = el.value; touch(); } }
  else if (k === 'pick-q') { sheet.st.q = el.value; $('#picklist').innerHTML = sheet.list(); }
  else if (k === 'cx') sheet.cx[el.dataset.k] = el.value;
});
document.addEventListener('change', async (ev) => {
  const el = ev.target.closest('[data-ch]'); if (!el) return;
  const k = el.dataset.ch;
  if (k === 'prog-ex') { ui.progEx = el.value; render(); }
  else if (k === 'set-start') { if (el.value) { S.settings.programStart = el.value; saveSettings(); if (S.active && !S.active.persisted) S.active = null; render(); } }
  else if (k === 'pf-name') { sheet.p.name = el.value.trim() || 'Profile'; saveProfiles(); render(); }
  else if (k === 'day-name') { const d = S.program.days.find((x) => x.id === el.dataset.d); d.name = el.value.trim() || d.name; saveProgram(); render(); }
  else if (k === 'cx') { sheet.cx[el.dataset.k] = el.value; if (el.dataset.k === 'load') { sheet.cx.equip = new Set(el.value === 'bw' ? [] : el.value === 'machine' ? ['cable'] : [el.value]); renderSheet(); } }
  else if (k === 'import') {
    const f = el.files?.[0]; if (!f) return;
    try { await importJSON(await f.text()); render(); toast(`Restored ${S.sessions.length} workouts`); } catch (e) { toast(e.message || 'Import failed'); }
    el.value = '';
  }
});
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-a]');
  if (!el || el.disabled) return;
  const fn = ACTIONS[el.dataset.a];
  if (fn) { ev.preventDefault(); fn(el, ev); }
});

// ---------- routing ----------
const TABS = [['today', 'Today', 'dumbbell'], ['program', 'Program', 'clipboard-list'], ['progress', 'Progress', 'trending-up'], ['history', 'History', 'history'], ['settings', 'Settings', 'settings']];
function render() {
  app.innerHTML = VIEWS[view]();
  $('.tabbar').innerHTML = TABS.map(([k, l, i]) => `<a href="#${k}" class="${k === view ? 'on' : ''}">${icon(i)}<span>${l}</span></a>`).join('');
  if (view === 'progress') drawCharts();
}
function route() {
  const v = location.hash.slice(1);
  const nv = VIEWS[v] ? v : 'today';
  if (nv !== view) { view = nv; closeSheet(); window.scrollTo(0, 0); }
  ui.confirmDel = null;
  render();
}
window.addEventListener('hashchange', route);

(async function init() {
  try {
    await loadAll();
  } catch (e) {
    app.innerHTML = `<div class="card" style="margin-top:40px">Could not open storage: ${esc(e.message)}</div>`;
    return;
  }
  route();
  const saved = JSON.parse(localStorage.getItem('timer') || 'null');
  if (saved && saved.end > Date.now() - 30000) { Object.assign(T, saved); runTimer(); }
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && T.end) tickTimer(); });
})();
