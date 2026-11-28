// IndexedDB storage via Dexie. Everything lives on-device.
import { buildProgram, defaultProfiles } from './programs.js';
import { setCustomExercises } from './engine.js';

const Dexie = window.Dexie;
export const db = new Dexie('strength-pwa');
db.version(1).stores({ kv: 'key', sessions: '++id, date', bodyweight: '++id, date', custom: 'id' });

const todayISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
};
export const DEFAULT_SETTINGS = () => ({
  activeProfile: 'p_gym',
  programStart: todayISO(),
  deloadOn: true,
  deloadEvery: 6,
  restMain: 180,
  restSec: 120,
  restAcc: 90,
  sound: true,
  perWeek: 4,
});

export const S = {
  settings: null, profiles: [], program: null, overrides: {}, sessions: [], bw: [], custom: [], active: null,
};

const kvGet = async (k) => (await db.kv.get(k))?.value;
const kvSet = (k, value) => db.kv.put({ key: k, value });

export async function loadAll() {
  const [settings, profiles, program, overrides, active, sessions, bw, custom] = await Promise.all([
    kvGet('settings'), kvGet('profiles'), kvGet('program'), kvGet('overrides'), kvGet('active'),
    db.sessions.toArray(), db.bodyweight.toArray(), db.custom.toArray(),
  ]);
  S.settings = { ...DEFAULT_SETTINGS(), ...(settings || {}) };
  S.profiles = profiles?.length ? profiles : defaultProfiles();
  S.program = program || buildProgram('ul4');
  S.overrides = overrides || {};
  S.active = active || null;
  S.sessions = sessions.sort((a, b) => a.date.localeCompare(b.date));
  S.bw = bw.sort((a, b) => a.date.localeCompare(b.date));
  S.custom = custom;
  setCustomExercises(custom);
  if (!settings) await Promise.all([saveSettings(), saveProfiles(), saveProgram()]);
}

export const saveSettings = () => kvSet('settings', S.settings);
export const saveProfiles = () => kvSet('profiles', S.profiles);
export const saveProgram = () => kvSet('program', S.program);
export const saveOverrides = () => kvSet('overrides', S.overrides);
export const saveActive = () => (S.active ? kvSet('active', S.active) : db.kv.delete('active'));

export async function addSession(s) { s.id = await db.sessions.add(s); S.sessions.push(s); return s; }
export async function deleteSession(id) { await db.sessions.delete(id); S.sessions = S.sessions.filter((s) => s.id !== id); }
export async function addBW(entry) { entry.id = await db.bodyweight.add(entry); S.bw.push(entry); S.bw.sort((a, b) => a.date.localeCompare(b.date)); }
export async function deleteBW(id) { await db.bodyweight.delete(id); S.bw = S.bw.filter((b) => b.id !== id); }
export async function saveCustom(e) { await db.custom.put(e); S.custom = [...S.custom.filter((c) => c.id !== e.id), e]; setCustomExercises(S.custom); }
export async function deleteCustom(id) { await db.custom.delete(id); S.custom = S.custom.filter((c) => c.id !== id); setCustomExercises(S.custom); }

export function exportJSON() {
  return JSON.stringify({
    app: 'strength-pwa', version: 1, exportedAt: new Date().toISOString(),
    settings: S.settings, profiles: S.profiles, program: S.program, overrides: S.overrides, active: S.active,
    sessions: S.sessions, bodyweight: S.bw, custom: S.custom,
  });
}

export async function importJSON(text) {
  const d = JSON.parse(text);
  if (d.app !== 'strength-pwa' || !Array.isArray(d.sessions)) throw new Error('Not a Strength backup file');
  await db.transaction('rw', db.kv, db.sessions, db.bodyweight, db.custom, async () => {
    await Promise.all([db.kv.clear(), db.sessions.clear(), db.bodyweight.clear(), db.custom.clear()]);
    await db.kv.bulkPut([
      { key: 'settings', value: d.settings }, { key: 'profiles', value: d.profiles },
      { key: 'program', value: d.program }, { key: 'overrides', value: d.overrides || {} },
      ...(d.active ? [{ key: 'active', value: d.active }] : []),
    ]);
    await db.sessions.bulkPut(d.sessions);
    await db.bodyweight.bulkPut(d.bodyweight || []);
    await db.custom.bulkPut(d.custom || []);
  });
  await loadAll();
}

export async function wipeAll() {
  await Promise.all([db.kv.clear(), db.sessions.clear(), db.bodyweight.clear(), db.custom.clear()]);
  await loadAll();
}
