// Built-in programs, defined by movement pattern so they work with any equipment profile.
// role: main (heavier, longer rest) | sec | acc

export const ROLES = {
  main: { name: 'Main lift', sets: 3, repMin: 6, repMax: 10 },
  sec: { name: 'Secondary', sets: 3, repMin: 8, repMax: 12 },
  acc: { name: 'Accessory', sets: 3, repMin: 10, repMax: 15 },
};

const s = (pattern, role, prefer = [], extra = {}) => ({ pattern, role, prefer, ...extra });

export const TEMPLATES = {
  ul4: {
    name: 'Upper / Lower',
    short: '4-day',
    perWeek: 4,
    days: [
      { name: 'Upper A', slots: [
        s('hpush', 'main', ['bb_bench']),
        s('hpull', 'main', ['bb_row', 'cs_db_row']),
        s('vpush', 'sec', ['db_seated_ohp', 'db_ohp']),
        s('vpull', 'sec', ['chinup', 'lat_pulldown']),
        s('lateral', 'acc'),
        s('biceps', 'acc', ['db_curl']),
        s('triceps', 'acc', ['pushdown']),
      ] },
      { name: 'Lower A', slots: [
        s('squat', 'main', ['bb_squat']),
        s('hinge', 'sec', ['bb_rdl', 'db_rdl']),
        s('lunge', 'sec', ['db_bss']),
        s('knee_flex', 'acc'),
        s('calves', 'acc'),
        s('core', 'acc', ['cable_crunch']),
      ] },
      { name: 'Upper B', slots: [
        s('vpush', 'main', ['bb_ohp']),
        s('vpull', 'main', ['pullup']),
        s('ipush', 'sec', ['db_incline']),
        s('hpull', 'sec', ['cable_row', 'cs_db_row', 'db_row']),
        s('rear_delt', 'acc'),
        s('biceps', 'acc', ['incline_curl', 'hammer_curl']),
        s('triceps', 'acc', ['cable_oh_ext', 'db_oh_ext']),
      ] },
      { name: 'Lower B', slots: [
        s('hinge_heavy', 'main', ['bb_deadlift']),
        s('squat', 'sec', ['leg_press', 'front_squat']),
        s('knee_ext', 'acc'),
        s('knee_flex', 'acc', ['lying_leg_curl']),
        s('calves', 'acc'),
        s('core', 'acc', ['hanging_leg_raise']),
      ] },
    ],
  },
  fb3: {
    name: 'Full Body',
    short: '3-day',
    perWeek: 3,
    days: [
      { name: 'Full Body A', slots: [
        s('squat', 'main', ['bb_squat']),
        s('hpush', 'main', ['bb_bench']),
        s('hpull', 'sec', ['bb_row', 'cs_db_row']),
        s('hinge', 'sec', ['bb_rdl', 'db_rdl']),
        s('lateral', 'acc'),
        s('core', 'acc'),
      ] },
      { name: 'Full Body B', slots: [
        s('hinge_heavy', 'main', ['bb_deadlift']),
        s('vpush', 'main', ['bb_ohp']),
        s('vpull', 'sec', ['pullup']),
        s('lunge', 'sec', ['db_bss']),
        s('biceps', 'acc'),
        s('triceps', 'acc'),
      ] },
      { name: 'Full Body C', slots: [
        s('squat', 'sec', ['front_squat', 'leg_press']),
        s('ipush', 'main', ['bb_incline', 'db_incline']),
        s('hpull', 'sec', ['cable_row', 'db_row']),
        s('knee_flex', 'acc'),
        s('rear_delt', 'acc'),
        s('calves', 'acc'),
      ] },
    ],
  },
  ppl: {
    name: 'Push / Pull / Legs',
    short: '3–6 day',
    perWeek: 6,
    days: [
      { name: 'Push', slots: [
        s('hpush', 'main', ['bb_bench']),
        s('vpush', 'sec', ['db_seated_ohp', 'db_ohp']),
        s('ipush', 'sec', ['db_incline']),
        s('lateral', 'acc'),
        s('fly', 'acc'),
        s('triceps', 'acc'),
      ] },
      { name: 'Pull', slots: [
        s('vpull', 'main', ['pullup']),
        s('hpull', 'main', ['bb_row']),
        s('hpull', 'sec', ['cs_db_row', 'cable_row', 'db_row']),
        s('rear_delt', 'acc'),
        s('biceps', 'acc'),
        s('biceps', 'acc', ['hammer_curl']),
      ] },
      { name: 'Legs', slots: [
        s('squat', 'main', ['bb_squat']),
        s('hinge', 'sec', ['bb_rdl', 'db_rdl']),
        s('lunge', 'sec'),
        s('knee_flex', 'acc'),
        s('knee_ext', 'acc'),
        s('calves', 'acc'),
      ] },
    ],
  },
};

let n = 0;
const uid = (p) => p + Date.now().toString(36) + (n++).toString(36) + Math.random().toString(36).slice(2, 5);
export { uid };

export function buildProgram(templateId) {
  const t = TEMPLATES[templateId];
  return {
    template: templateId,
    next: 0,
    days: t.days.map((d) => ({
      id: uid('d'),
      name: d.name,
      slots: d.slots.map((sl) => ({ id: uid('s'), ...ROLES[sl.role], ...sl, name: undefined })),
    })),
  };
}

const DB_FULL = [2.5, 5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 27.5, 30, 32.5, 35, 37.5, 40, 42.5, 45, 47.5, 50];
export function defaultProfiles() {
  const all = {};
  ['db', 'bench', 'incline', 'bb', 'rack', 'pullup', 'dip', 'cable', 'kb', 'band', 'vest', 'leg_press', 'lat_pulldown',
    'row_machine', 'press_machine', 'pec_deck', 'leg_curl', 'leg_ext', 'calf_machine'].forEach((k) => (all[k] = true));
  const base = { dbWeights: DB_FULL, kbWeights: [8, 12, 16, 20, 24, 28, 32], plates: [25, 20, 15, 10, 5, 2.5, 1.25], bar: 20, machineStep: 2.5, bands: [1, 2, 3, 4] };
  return [
    { id: 'p_gym', name: 'Full gym', icon: 'building-2', equip: all, ...base },
    { id: 'p_home', name: 'Home – dumbbells, no bench', icon: 'house', equip: { db: true, pullup: true, band: true }, ...base,
      dbWeights: [2.5, 5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25] },
    { id: 'p_travel', name: 'Travel – bodyweight', icon: 'plane', equip: {}, ...base },
  ];
}
