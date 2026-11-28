// Exercise library. Each exercise is tagged with the equipment it needs and the
// movement pattern it trains, so the program can substitute by pattern.
// Images and long instructions come from free-exercise-db (public domain, Unlicense),
// bundled locally in /img and /js/instructions.js.

export const EQUIPMENT = [
  { id: 'db', name: 'Dumbbells', hint: 'Pick your weights below' },
  { id: 'bench', name: 'Flat bench' },
  { id: 'incline', name: 'Adjustable bench', hint: 'Incline / seated' },
  { id: 'bb', name: 'Barbell + plates' },
  { id: 'rack', name: 'Squat rack' },
  { id: 'pullup', name: 'Pull-up bar' },
  { id: 'dip', name: 'Dip bars' },
  { id: 'cable', name: 'Cable machine' },
  { id: 'kb', name: 'Kettlebells' },
  { id: 'band', name: 'Resistance bands' },
  { id: 'vest', name: 'Dip belt / weight vest', hint: 'Lets pull-ups and dips progress with load' },
  { id: 'leg_press', name: 'Leg press', group: 'Machines' },
  { id: 'lat_pulldown', name: 'Lat pulldown', group: 'Machines' },
  { id: 'row_machine', name: 'Seated row machine', group: 'Machines' },
  { id: 'press_machine', name: 'Chest / shoulder press machine', group: 'Machines' },
  { id: 'pec_deck', name: 'Pec deck / reverse fly', group: 'Machines' },
  { id: 'leg_curl', name: 'Leg curl', group: 'Machines' },
  { id: 'leg_ext', name: 'Leg extension', group: 'Machines' },
  { id: 'calf_machine', name: 'Calf raise machine', group: 'Machines' },
];

export const PATTERNS = {
  hpush: { name: 'Horizontal push', fallback: [] },
  ipush: { name: 'Incline push', fallback: ['hpush'] },
  vpush: { name: 'Vertical push', fallback: ['ipush'] },
  vpull: { name: 'Vertical pull', fallback: ['hpull'] },
  hpull: { name: 'Horizontal pull', fallback: ['vpull'] },
  squat: { name: 'Squat', fallback: ['lunge'] },
  lunge: { name: 'Single-leg', fallback: ['squat'] },
  hinge_heavy: { name: 'Deadlift', fallback: ['hinge'] },
  hinge: { name: 'Hip hinge', fallback: ['hinge_heavy'] },
  knee_flex: { name: 'Hamstring curl', fallback: ['hinge'] },
  knee_ext: { name: 'Quad isolation', fallback: ['lunge'] },
  calves: { name: 'Calves', fallback: [] },
  biceps: { name: 'Biceps', fallback: ['vpull'] },
  triceps: { name: 'Triceps', fallback: ['hpush'] },
  lateral: { name: 'Side delts', fallback: ['vpush'] },
  rear_delt: { name: 'Rear delts', fallback: ['hpull'] },
  fly: { name: 'Chest fly', fallback: ['hpush'] },
  core: { name: 'Core', fallback: [] },
};

// load: bb | db | kb | machine | band | bw
// rank: preference for an experienced lifter when the equipment is available
// variant: true = harder progression of a bodyweight move, never auto-picked
// harder: id of the next-harder variation
// reps: [min,max] override when the exercise needs a different range (easy bodyweight moves)
// weighted: bodyweight move that can take added load (belt / vest / backpack)
const L = [];
const E = (id, name, pattern, equip, load, rank, img, cue, o = {}) =>
  L.push({ id, name, pattern, equip, load, rank, img, cue, ...o });

// Horizontal push
E('bb_bench', 'Barbell Bench Press', 'hpush', ['bb', 'bench', 'rack'], 'bb', 100, 'Barbell_Bench_Press_-_Medium_Grip', 'Pin shoulder blades, feet driving. Touch low chest, press up and slightly back.', { main: true });
E('db_bench', 'Dumbbell Bench Press', 'hpush', ['db', 'bench'], 'db', 92, 'Dumbbell_Bench_Press', 'Elbows ~45°, deep stretch at the bottom, press the bells together over the chest.');
E('machine_chest', 'Machine Chest Press', 'hpush', ['press_machine'], 'machine', 84, 'Leverage_Chest_Press', 'Handles at mid-chest. Control the stretch, drive without shrugging.');
E('cable_chest', 'Cable Chest Press', 'hpush', ['cable'], 'machine', 74, 'Cable_Chest_Press', 'Split stance, brace hard, press forward and slightly together.');
E('bb_floor', 'Barbell Floor Press', 'hpush', ['bb'], 'bb', 76, 'Floor_Press', 'Upper arms touch the floor softly, pause, then press. Great when there is no bench.');
E('db_floor', 'Dumbbell Floor Press', 'hpush', ['db'], 'db', 72, 'Dumbbell_Floor_Press', 'Knees bent, triceps settle on the floor for a beat, then drive up.');
E('kb_floor', 'Kettlebell Floor Press', 'hpush', ['kb'], 'kb', 64, 'One-Arm_Kettlebell_Floor_Press', 'Bell rests on the back of the wrist. Elbow touches down, press straight up.');
E('chest_dip', 'Chest Dip', 'hpush', ['dip'], 'bw', 70, 'Dips_-_Chest_Version', 'Lean forward, elbows flare slightly, sink until shoulders are below elbows.', { weighted: true, reps: [6, 12] });
E('band_chest', 'Band Chest Press', 'hpush', ['band'], 'band', 56, null, 'Anchor band behind you at chest height. Press out and squeeze at lockout.');
E('pushup', 'Push-Up', 'hpush', [], 'bw', 50, 'Pushups', 'Rigid plank, chest to the floor, elbows ~45°.', { reps: [12, 25], harder: 'deficit_pushup' });
E('deficit_pushup', 'Deficit Push-Up', 'hpush', [], 'bw', 52, 'Push-Up_Wide', 'Hands on books or chairs so the chest sinks below hand level. Slow down, fast up.', { reps: [10, 20], variant: true, harder: 'archer_pushup' });
E('archer_pushup', 'Archer Push-Up', 'hpush', [], 'bw', 54, null, 'Wide hands, shift onto one arm while the other stays straight. Reps per side.', { reps: [6, 12], variant: true, harder: 'one_arm_pushup' });
E('one_arm_pushup', 'One-Arm Push-Up', 'hpush', [], 'bw', 55, 'Single-Arm_Push-Up', 'Feet wide, squeeze glutes, keep hips square. Reps per side.', { reps: [3, 8], variant: true });

// Incline push
E('bb_incline', 'Incline Barbell Bench Press', 'ipush', ['bb', 'incline', 'rack'], 'bb', 98, 'Barbell_Incline_Bench_Press_-_Medium_Grip', '30° bench. Touch just under the collarbone, press back over the face.', { main: true });
E('db_incline', 'Incline Dumbbell Press', 'ipush', ['db', 'incline'], 'db', 95, 'Incline_Dumbbell_Press', '30° bench. Full stretch, press up and in.');
E('machine_incline', 'Incline Machine Press', 'ipush', ['press_machine'], 'machine', 84, 'Leverage_Incline_Chest_Press', 'Seat so handles line up with upper chest. Smooth reps, no bounce.');
E('cable_incline', 'Low-to-High Cable Press', 'ipush', ['cable'], 'machine', 72, 'Incline_Cable_Chest_Press', 'Pulleys low, press up and together at a 30° angle.');
E('landmine_db', 'Single-Arm Dumbbell Incline (Floor)', 'ipush', ['db'], 'db', 62, null, 'Lie with hips raised in a bridge to create an incline. Press one bell at a time.');
E('fe_pushup', 'Feet-Elevated Push-Up', 'ipush', [], 'bw', 50, 'Push-Ups_With_Feet_Elevated', 'Feet on a chair, body straight, chest to floor.', { reps: [10, 20], harder: 'archer_pushup' });

// Vertical push
E('bb_ohp', 'Overhead Press', 'vpush', ['bb', 'rack'], 'bb', 98, 'Standing_Military_Press', 'Glutes tight, bar from collarbone, head through at lockout.', { main: true });
E('db_seated_ohp', 'Seated Dumbbell Shoulder Press', 'vpush', ['db', 'incline'], 'db', 93, 'Seated_Dumbbell_Press', 'Near-upright back rest, bells to ear level, press up and slightly in.');
E('db_ohp', 'Standing Dumbbell Press', 'vpush', ['db'], 'db', 88, 'Standing_Dumbbell_Press', 'Brace ribs down, press without leaning back.');
E('machine_ohp', 'Machine Shoulder Press', 'vpush', ['press_machine'], 'machine', 84, 'Machine_Shoulder_Military_Press', 'Handles at shoulder height, press smoothly, do not lock hard.');
E('kb_ohp', 'Kettlebell Overhead Press', 'vpush', ['kb'], 'kb', 78, 'Two-Arm_Kettlebell_Military_Press', 'Bells in the rack position, squeeze glutes, press to lockout by the ears.');
E('cable_ohp', 'Cable Shoulder Press', 'vpush', ['cable'], 'machine', 70, 'Cable_Shoulder_Press', 'Pulleys low, sit or kneel between them, press overhead.');
E('band_ohp', 'Band Overhead Press', 'vpush', ['band'], 'band', 56, 'Shoulder_Press_-_With_Bands', 'Stand on the band, press overhead, slow on the way down.');
E('pike_pushup', 'Pike Push-Up', 'vpush', [], 'bw', 50, null, 'Hips high, head travels forward of the hands into a tripod.', { reps: [8, 15], harder: 'elev_pike' });
E('elev_pike', 'Feet-Elevated Pike Push-Up', 'vpush', [], 'bw', 52, null, 'Feet on a chair, torso near vertical. Head to the floor, press back.', { reps: [6, 12], variant: true, harder: 'hspu' });
E('hspu', 'Wall Handstand Push-Up', 'vpush', [], 'bw', 54, 'Handstand_Push-Ups', 'Kick up to the wall, lower head to a cushion, press to lockout.', { reps: [3, 8], variant: true });

// Vertical pull
E('pullup', 'Pull-Up', 'vpull', ['pullup'], 'bw', 100, 'Pullups', 'Dead hang, drive elbows to ribs, chin over the bar.', { weighted: true, reps: [5, 10], main: true });
E('chinup', 'Chin-Up', 'vpull', ['pullup'], 'bw', 96, 'Chin-Up', 'Palms facing you, full hang to chest near the bar.', { weighted: true, reps: [5, 10] });
E('lat_pulldown', 'Lat Pulldown', 'vpull', ['lat_pulldown'], 'machine', 90, 'Wide-Grip_Lat_Pulldown', 'Slight lean back, pull to the upper chest, full stretch at the top.');
E('cable_pulldown', 'Half-Kneeling Single-Arm Pulldown', 'vpull', ['cable'], 'machine', 82, 'One_Arm_Lat_Pulldown', 'High pulley, kneel, pull elbow down to the hip.');
E('band_pulldown', 'Band Lat Pulldown', 'vpull', ['band'], 'band', 60, null, 'Anchor band overhead (door anchor). Kneel, pull elbows down and back.');
E('db_pullover', 'Dumbbell Pullover', 'vpull', ['db', 'bench'], 'db', 40, 'Straight-Arm_Dumbbell_Pullover', 'Slight elbow bend, deep stretch overhead, pull back to the chest with the lats.');

// Horizontal pull
E('bb_row', 'Barbell Row', 'hpull', ['bb'], 'bb', 95, 'Bent_Over_Barbell_Row', 'Hinge to ~45°, brace, pull to the lower ribs.', { main: true });
E('cs_db_row', 'Chest-Supported Dumbbell Row', 'hpull', ['db', 'incline'], 'db', 93, 'Dumbbell_Incline_Row', 'Chest on a 30° bench, pull elbows back, squeeze shoulder blades.');
E('cable_row', 'Seated Cable Row', 'hpull', ['cable'], 'machine', 92, 'Seated_Cable_Rows', 'Tall chest, pull to the stomach, let the shoulders reach forward on the stretch.');
E('db_row', 'One-Arm Dumbbell Row', 'hpull', ['db'], 'db', 90, 'One-Arm_Dumbbell_Row', 'Brace on a bench or knee, pull the bell to the hip.');
E('machine_row', 'Machine Row', 'hpull', ['row_machine'], 'machine', 88, 'Leverage_Iso_Row', 'Chest on the pad, drive elbows back, pause at the squeeze.');
E('kb_row', 'Kettlebell Row', 'hpull', ['kb'], 'kb', 75, 'One-Arm_Kettlebell_Row', 'Staggered stance, flat back, row to the hip.');
E('inverted_row', 'Inverted Row', 'hpull', [], 'bw', 55, 'Inverted_Row', 'Under a sturdy table or low bar. Body straight, chest to the edge.', { reps: [8, 15], weighted: false });
E('band_row', 'Band Row', 'hpull', ['band'], 'band', 60, null, 'Anchor at chest height. Pull to the ribs, squeeze, slow return.');

// Squat
E('bb_squat', 'Barbell Back Squat', 'squat', ['bb', 'rack'], 'bb', 100, 'Barbell_Squat', 'Big breath, knees track toes, break parallel, drive up.', { main: true });
E('front_squat', 'Front Squat', 'squat', ['bb', 'rack'], 'bb', 92, 'Front_Barbell_Squat', 'Elbows high, upright torso, sit straight down.', { main: true });
E('leg_press', 'Leg Press', 'squat', ['leg_press'], 'machine', 88, 'Leg_Press', 'Feet mid-platform, lower until hips start to tuck, no lockout.');
E('kb_front_squat', 'Double Kettlebell Front Squat', 'squat', ['kb'], 'kb', 74, 'Front_Squats_With_Two_Kettlebells', 'Bells in the rack, elbows in, sit between the hips.');
E('db_goblet', 'Dumbbell Goblet Squat', 'squat', ['db'], 'db', 70, 'Goblet_Squat', 'Hold the bell at the chest, elbows inside knees at the bottom.');
E('kb_goblet', 'Kettlebell Goblet Squat', 'squat', ['kb'], 'kb', 68, 'Goblet_Squat', 'Hold the horns, sit deep, chest tall.');
E('band_squat', 'Banded Squat', 'squat', ['band'], 'band', 50, 'Squats_-_With_Bands', 'Stand on the band, loop over shoulders, squat deep.');
E('bw_squat', 'Bodyweight Squat (tempo)', 'squat', [], 'bw', 40, 'Bodyweight_Squat', '3-second descent, full depth, explode up.', { reps: [15, 30], harder: 'box_pistol' });
E('box_pistol', 'Box Pistol Squat', 'squat', [], 'bw', 42, 'Single-Leg_High_Box_Squat', 'Single leg, sit back to a chair, stand without rocking. Reps per side.', { reps: [6, 12], variant: true, harder: 'pistol' });
E('pistol', 'Pistol Squat', 'squat', [], 'bw', 44, 'Kettlebell_Pistol_Squat', 'Free leg straight out, full depth on one leg. Reps per side.', { reps: [3, 8], variant: true });

// Single-leg
E('bb_lunge', 'Barbell Reverse Lunge', 'lunge', ['bb', 'rack'], 'bb', 88, 'Barbell_Lunge', 'Step back, back knee kisses the floor, drive through the front heel.');
E('db_bss', 'Dumbbell Bulgarian Split Squat', 'lunge', ['db', 'bench'], 'db', 95, 'Split_Squat_with_Dumbbells', 'Rear foot on the bench, slight forward lean, front knee over toes.');
E('db_lunge', 'Dumbbell Reverse Lunge', 'lunge', ['db'], 'db', 88, 'Dumbbell_Rear_Lunge', 'Long step back, vertical shin, push the floor away.');
E('db_stepup', 'Dumbbell Step-Up', 'lunge', ['db', 'bench'], 'db', 80, 'Dumbbell_Step_Ups', 'Whole foot on the box, lead leg does the work, no push-off.');
E('kb_lunge', 'Kettlebell Reverse Lunge', 'lunge', ['kb'], 'kb', 74, null, 'Bells in the rack or at the sides, step back, drive up.');
E('band_split', 'Banded Split Squat', 'lunge', ['band'], 'band', 52, 'Split_Squats', 'Band under the front foot and over the shoulders.');
E('bw_bss', 'Bulgarian Split Squat (bodyweight)', 'lunge', [], 'bw', 50, 'Split_Squats', 'Rear foot on a chair or couch. 3-second descent. Reps per side.', { reps: [10, 20], harder: 'bw_shrimp' });
E('bw_shrimp', 'Shrimp Squat', 'lunge', [], 'bw', 52, null, 'Hold the rear foot behind you, lower the knee to the floor. Reps per side.', { reps: [5, 10], variant: true });

// Deadlift
E('bb_deadlift', 'Deadlift', 'hinge_heavy', ['bb'], 'bb', 100, 'Barbell_Deadlift', 'Bar over mid-foot, pull slack out, push the floor away, lock hips and knees together.', { main: true });
E('db_deadlift', 'Dumbbell Deadlift', 'hinge_heavy', ['db'], 'db', 70, 'Stiff-Legged_Dumbbell_Deadlift', 'Bells at the sides, hips back, stand tall. Use when there is no barbell.');

// Hinge / hip
E('bb_rdl', 'Romanian Deadlift', 'hinge', ['bb'], 'bb', 98, 'Romanian_Deadlift', 'Soft knees, push hips back until hamstrings bite, bar stays on the legs.', { main: true });
E('db_rdl', 'Dumbbell Romanian Deadlift', 'hinge', ['db'], 'db', 90, 'Stiff-Legged_Dumbbell_Deadlift', 'Bells slide down the thighs, hips back, neutral spine.');
E('hip_thrust', 'Barbell Hip Thrust', 'hinge', ['bb', 'bench'], 'bb', 85, 'Barbell_Hip_Thrust', 'Shoulders on the bench, chin tucked, drive hips to full lockout and pause.');
E('db_sl_rdl', 'Single-Leg Dumbbell RDL', 'hinge', ['db'], 'db', 80, 'Kettlebell_One-Legged_Deadlift', 'Hips square, reach the free leg back, feel the stance hamstring.');
E('kb_swing', 'Kettlebell Swing', 'hinge', ['kb'], 'kb', 76, 'One-Arm_Kettlebell_Swings', 'Hike the bell back, snap the hips, float to chest height.');
E('kb_sl_rdl', 'Single-Leg Kettlebell RDL', 'hinge', ['kb'], 'kb', 72, 'Kettlebell_One-Legged_Deadlift', 'Bell in the opposite hand, long spine, slow down.');
E('cable_pullthrough', 'Cable Pull-Through', 'hinge', ['cable'], 'machine', 70, null, 'Face away from a low pulley, hinge back, squeeze the glutes to stand.');
E('band_gm', 'Band Good Morning', 'hinge', ['band'], 'band', 55, 'Band_Good_Morning', 'Band under feet and behind the neck, hinge until the back is near parallel.');
E('sl_hip_thrust', 'Single-Leg Hip Thrust', 'hinge', [], 'bw', 45, 'Single_Leg_Glute_Bridge', 'Shoulders on a couch, one foot down, drive hips up and pause 2s. Reps per side.', { reps: [10, 20] });

// Hamstring curl
E('seated_leg_curl', 'Seated Leg Curl', 'knee_flex', ['leg_curl'], 'machine', 96, 'Seated_Leg_Curl', 'Lean forward slightly for a bigger stretch, curl hard, slow return.');
E('lying_leg_curl', 'Lying Leg Curl', 'knee_flex', ['leg_curl'], 'machine', 94, 'Lying_Leg_Curls', 'Hips pinned down, curl to the glutes, 2-second lowering.');
E('db_leg_curl', 'Dumbbell Leg Curl', 'knee_flex', ['db', 'bench'], 'db', 62, null, 'Face down on a bench, bell between the feet, curl slowly.');
E('band_leg_curl', 'Band Leg Curl', 'knee_flex', ['band'], 'band', 58, 'Seated_Band_Hamstring_Curl', 'Anchor low in front, seated, curl heels under you.');
E('slider_curl', 'Slider Leg Curl', 'knee_flex', [], 'bw', 50, 'Ball_Leg_Curl', 'Heels on a towel on a smooth floor, hips up, curl in and extend slowly.', { reps: [8, 15], harder: 'sl_slider_curl' });
E('sl_slider_curl', 'Single-Leg Slider Curl', 'knee_flex', [], 'bw', 52, 'Ball_Leg_Curl', 'One heel on the towel, hips stay high. Reps per side.', { reps: [6, 12], variant: true, harder: 'nordic' });
E('nordic', 'Nordic Curl', 'knee_flex', [], 'bw', 54, 'Natural_Glute_Ham_Raise', 'Heels anchored, lower as slowly as you can, push back up with the hands.', { reps: [3, 8], variant: true });

// Quad isolation
E('leg_ext', 'Leg Extension', 'knee_ext', ['leg_ext'], 'machine', 95, 'Leg_Extensions', 'Pad on the lower shin, squeeze at the top for a second.');
E('band_leg_ext', 'Band Leg Extension', 'knee_ext', ['band'], 'band', 55, null, 'Seated, band anchored behind, extend the knee fully.');
E('sissy_squat', 'Sissy Squat', 'knee_ext', [], 'bw', 50, 'Weighted_Sissy_Squat', 'Hold a doorframe, knees forward, lean back with straight hips.', { reps: [8, 15] });

// Calves
E('calf_machine', 'Standing Calf Raise (machine)', 'calves', ['calf_machine'], 'machine', 95, 'Standing_Calf_Raises', 'Full stretch at the bottom, 1-second pause, rise high.');
E('lp_calf', 'Leg Press Calf Raise', 'calves', ['leg_press'], 'machine', 86, 'Calf_Press_On_The_Leg_Press_Machine', 'Balls of the feet low on the platform, slow full range.');
E('bb_calf', 'Barbell Calf Raise', 'calves', ['bb', 'rack'], 'bb', 80, 'Standing_Barbell_Calf_Raise', 'Toes on a plate, deep stretch, controlled.');
E('db_calf', 'Single-Leg Dumbbell Calf Raise', 'calves', ['db'], 'db', 82, 'Standing_Dumbbell_Calf_Raise', 'On a step, bell in one hand, pause at the bottom. Reps per side.');
E('bw_calf', 'Single-Leg Calf Raise', 'calves', [], 'bw', 50, 'Calf_Raise_On_A_Dumbbell', 'On a step, pause 2s in the stretch. Reps per side.', { reps: [12, 25] });

// Biceps
E('db_curl', 'Dumbbell Curl', 'biceps', ['db'], 'db', 92, 'Dumbbell_Bicep_Curl', 'Elbows pinned, supinate on the way up, slow down.');
E('bb_curl', 'Barbell Curl', 'biceps', ['bb'], 'bb', 90, 'Barbell_Curl', 'Shoulder-width grip, no swing, full extension.');
E('incline_curl', 'Incline Dumbbell Curl', 'biceps', ['db', 'incline'], 'db', 88, 'Incline_Dumbbell_Curl', '45° bench, arms hang behind the body for a deep stretch.');
E('cable_curl', 'Cable Curl', 'biceps', ['cable'], 'machine', 88, 'Standing_Biceps_Cable_Curl', 'Constant tension, elbows still, squeeze at the top.');
E('hammer_curl', 'Hammer Curl', 'biceps', ['db'], 'db', 85, 'Hammer_Curls', 'Neutral grip, curl across or straight up, no swing.');
E('kb_curl', 'Kettlebell Curl', 'biceps', ['kb'], 'kb', 60, null, 'Hold the handle sides or horns, curl with elbows tight.');
E('band_curl', 'Band Curl', 'biceps', ['band'], 'band', 58, null, 'Stand on the band, curl and squeeze hard at the top.');
E('bw_curl', 'Bodyweight Table Curl', 'biceps', [], 'bw', 35, null, 'Under a sturdy table, underhand grip on the edge, curl your body up.', { reps: [8, 15] });

// Triceps
E('pushdown', 'Rope Pushdown', 'triceps', ['cable'], 'machine', 92, 'Triceps_Pushdown_-_Rope_Attachment', 'Elbows fixed at the sides, spread the rope at the bottom.');
E('cable_oh_ext', 'Overhead Cable Extension', 'triceps', ['cable'], 'machine', 90, 'Triceps_Overhead_Extension_with_Rope', 'Face away, rope behind the head, full stretch, extend.');
E('skullcrusher', 'Barbell Skull Crusher', 'triceps', ['bb', 'bench'], 'bb', 86, 'EZ-Bar_Skullcrusher', 'Bar to the forehead or behind it, elbows stay pointed up.');
E('cgbp', 'Close-Grip Bench Press', 'triceps', ['bb', 'bench', 'rack'], 'bb', 86, 'Close-Grip_Barbell_Bench_Press', 'Shoulder-width grip, elbows tucked, touch the lower chest.');
E('db_oh_ext', 'Dumbbell Overhead Extension', 'triceps', ['db'], 'db', 85, 'Standing_Dumbbell_Triceps_Extension', 'One bell with both hands, lower behind the head, extend.');
E('db_skull', 'Dumbbell Skull Crusher', 'triceps', ['db', 'bench'], 'db', 84, 'Lying_Dumbbell_Tricep_Extension', 'Neutral grip, lower by the ears, extend.');
E('tri_dip', 'Triceps Dip', 'triceps', ['dip'], 'bw', 80, 'Dips_-_Triceps_Version', 'Upright torso, elbows back, lockout at the top.', { weighted: true, reps: [6, 12] });
E('kb_oh_ext', 'Kettlebell Overhead Extension', 'triceps', ['kb'], 'kb', 64, null, 'Hold the horns, lower behind the head.');
E('band_pushdown', 'Band Pushdown', 'triceps', ['band'], 'band', 58, null, 'Anchor overhead, elbows pinned, extend fully.');
E('diamond_pushup', 'Close-Grip Push-Up', 'triceps', [], 'bw', 50, 'Push-Ups_-_Close_Triceps_Position', 'Hands under the shoulders, elbows brush the ribs.', { reps: [10, 20], harder: 'bw_tri_ext' });
E('bw_tri_ext', 'Bodyweight Triceps Extension', 'triceps', [], 'bw', 52, 'Body_Tricep_Press', 'Hands on a table edge, lower forehead toward the hands, extend.', { reps: [6, 12], variant: true });
E('bench_dip', 'Chair Dip', 'triceps', [], 'bw', 45, 'Bench_Dips', 'Hands on a chair behind you, elbows back, shoulders down.', { reps: [12, 25] });

// Side delts
E('cable_lateral', 'Cable Lateral Raise', 'lateral', ['cable'], 'machine', 94, 'Standing_Low-Pulley_Deltoid_Raise', 'Cable behind the body, lead with the elbow to shoulder height.');
E('db_lateral', 'Dumbbell Lateral Raise', 'lateral', ['db'], 'db', 92, 'Side_Lateral_Raise', 'Slight lean forward, raise out not up, pinkies level.');
E('band_lateral', 'Band Lateral Raise', 'lateral', ['band'], 'band', 60, 'Lateral_Raise_-_With_Bands', 'Stand on the band, raise to shoulder height, slow down.');
E('kb_lateral', 'Kettlebell Lateral Raise', 'lateral', ['kb'], 'kb', 55, null, 'Light bell, bent elbow, raise to the side.');
E('bw_lateral', 'Side-Lying Lateral Lean Raise', 'lateral', [], 'bw', 30, null, 'Lie on your side and lift the top arm with a full squeeze, or use a filled water bottle.', { reps: [15, 30] });

// Rear delts
E('face_pull', 'Face Pull', 'rear_delt', ['cable'], 'machine', 95, 'Face_Pull', 'Rope to the forehead, elbows high, rotate the fists back.');
E('reverse_pec', 'Reverse Pec Deck', 'rear_delt', ['pec_deck'], 'machine', 90, 'Reverse_Machine_Flyes', 'Arms long, sweep back, no shrug.');
E('db_rear_fly', 'Dumbbell Reverse Fly', 'rear_delt', ['db'], 'db', 85, 'Reverse_Flyes', 'Hinge forward, slight elbow bend, sweep wide.');
E('band_pull_apart', 'Band Pull-Apart', 'rear_delt', ['band'], 'band', 75, 'Band_Pull_Apart', 'Arms straight at chest height, pull the band to the chest.', { reps: [15, 30] });
E('prone_ytw', 'Prone Y-T-W Raise', 'rear_delt', [], 'bw', 40, null, 'Face down, thumbs up, hold each letter 2s. 1 rep = Y+T+W.', { reps: [8, 15] });

// Chest fly
E('cable_fly', 'Cable Fly', 'fly', ['cable'], 'machine', 92, 'Flat_Bench_Cable_Flyes', 'Soft elbows, big stretch, hug a tree.');
E('pec_deck', 'Pec Deck', 'fly', ['pec_deck'], 'machine', 90, 'Butterfly', 'Elbows slightly bent, squeeze for a beat at the middle.');
E('db_fly', 'Dumbbell Fly', 'fly', ['db', 'bench'], 'db', 84, 'Dumbbell_Flyes', 'Lower in an arc until a deep stretch, stop before the bells touch.');
E('band_fly', 'Band Fly', 'fly', ['band'], 'band', 55, null, 'Anchor behind at chest height, hug forward.');

// Core
E('hanging_leg_raise', 'Hanging Leg Raise', 'core', ['pullup'], 'bw', 92, 'Hanging_Leg_Raise', 'Posterior pelvic tilt first, raise knees or legs without swinging.', { reps: [8, 15] });
E('cable_crunch', 'Cable Crunch', 'core', ['cable'], 'machine', 90, 'Cable_Crunch', 'Kneel, rope by the head, curl the spine down, hips stay put.');
E('pallof', 'Pallof Press', 'core', ['cable'], 'machine', 78, 'Pallof_Press', 'Side-on to the cable, press out, resist rotation.');
E('band_pallof', 'Band Pallof Press', 'core', ['band'], 'band', 70, null, 'Anchor at chest height, press out, hold 2s.');
E('kb_suitcase', 'Kettlebell Suitcase Carry (steps)', 'core', ['kb'], 'kb', 65, null, 'Heavy bell in one hand, walk tall without leaning. Reps = steps per side.', { reps: [20, 40] });
E('reverse_crunch', 'Reverse Crunch', 'core', [], 'bw', 50, 'Reverse_Crunch', 'Curl the hips off the floor, lower slowly.', { reps: [10, 20], harder: 'leg_raise' });
E('leg_raise', 'Lying Straight-Leg Raise', 'core', [], 'bw', 52, 'Flat_Bench_Lying_Leg_Raise', 'Low back pressed down, legs straight, slow lower.', { reps: [8, 15], variant: true });
E('plank', 'Plank (log seconds)', 'core', [], 'bw', 40, 'Plank', 'Squeeze glutes and quads, ribs down. Enter seconds held as reps.', { reps: [30, 60] });

export const BUILTIN = L;
