// Exercise library. Generic on purpose: anything personal lives in plan.json, never here.
// kind: reps | hold | cardio | heat | mob.  pat: what it trains (used to spot repeats).
// knee: 0 none, 1 still holds, 2 slow strength, 3 landings and small hops, 4 reactive jumps.
// place: 'travel' means no gym at all: a wall, a stair, a chair and a loaded backpack.
const G = ['gym'], H = ['home'], B = ['gym', 'home'], A = [...B, 'travel'];
const reps = (name, pat, o) => ({ name, kind: 'reps', pat, knee: 0, unit: 'lb', sets: 3, lo: 8, hi: 12, step: 5, rest: 90, place: B, ...o });
export const LIBRARY = {
  // push
  'dip': reps('Dips', 'push', { unit: 'bw', lo: 5, hi: 10, rest: 150, cue: 'Shoulders below elbows, slow on the way down.' }),
  'chest-press': reps('Chest press machine', 'push', { unit: 'lb per side', place: G, cue: 'Shoulder blades back. Stop with 2 reps left.' }),
  'push-up': reps('Push-ups', 'push', { unit: 'bw', lo: 8, hi: 20, step: 0, place: A, cue: '3 seconds down. Raise your feet when 20 is easy.' }),
  'db-press': reps('Dumbbell overhead press', 'push', { unit: 'lb each', cue: 'Ribs down, no back arch.' }),
  // pull
  'pull-up': reps('Pull-ups', 'pull', { unit: 'bw', lo: 2, hi: 8, rest: 150, cue: 'When you run out, jump up and lower for 5 seconds.' }),
  'assisted-pull-up': reps('Assisted pull-ups', 'pull', { unit: 'lb assist', step: -10, lo: 5, hi: 8, place: G, rest: 120, cue: 'Less assist is harder. Full hang at the bottom.' }),
  'lat-pulldown': reps('Lat pulldown', 'pull', { place: G, step: 10, cue: 'Elbows to your back pockets.' }),
  'row': reps('Seated row machine', 'pull', { place: G, step: 10, cue: 'Squeeze shoulder blades for a beat.' }),
  'inverted-row': reps('Inverted rows', 'pull', { unit: 'bw', lo: 6, hi: 12, step: 0, cue: 'Body straight, chest to the bar or straps.' }),
  'backpack-row': reps('Backpack rows', 'pull', { unit: 'lb pack', lo: 10, hi: 15, place: A, cue: 'Hinge at the hips, flat back. Pause at the top to make it harder.' }),
  'curl': reps('Curls', 'arms', { sets: 2, rest: 60, cue: 'No swing.' }),
  // core
  'knee-raise': reps('Hanging knee raises', 'core', { unit: 'bw', lo: 8, hi: 15, step: 0, sets: 2, rest: 60, cue: 'No swing, slow down.' }),
  'plank': { name: 'Plank', kind: 'hold', pat: 'core', knee: 0, sets: 2, sec: 40, rest: 45, place: A, cue: 'Squeeze glutes, breathe.' },
  'side-plank': { name: 'Side plank', kind: 'hold', pat: 'core', knee: 0, sets: 4, sec: 30, rest: 30, place: A, cue: 'Switch sides every set. Lift the top leg to make it harder.' },
  // hinge and hips
  'rdl': reps('Dumbbell Romanian deadlift', 'hinge', { unit: 'lb each', cue: 'Hips back, soft knees, flat back.' }),
  'glute-bridge': reps('Glute bridge', 'hinge', { unit: 'bw', lo: 10, hi: 15, sets: 2, rest: 60, place: A, cue: 'Hold 2 seconds at the top. One leg when 15 is easy.' }),
  'single-leg-bridge': reps('Single-leg hip bridge, per leg', 'hinge', { unit: 'bw', lo: 8, hi: 10, step: 0, rest: 60, place: A, cue: 'Hips level. Hold 2 seconds at the top to make it harder.' }),
  'single-leg-rdl': reps('Single-leg deadlift, per leg', 'hinge', { unit: 'bw', lo: 8, hi: 10, rest: 60, place: A, cue: 'Hips back, flat back, soft knee. Touch a wall for balance. Hold a backpack to make it harder.' }),
  'back-ext': reps('Back extensions', 'hinge', { unit: 'bw', lo: 10, hi: 15, sets: 2, rest: 60, place: G, cue: 'Stop at a straight line, do not arch.' }),
  'leg-curl': reps('Leg curl machine', 'hinge', { place: G, cue: '3 seconds on the way back.' }),
  'hip-abduction': reps('Hip abduction', 'hips', { lo: 12, hi: 15, sets: 2, rest: 60, cue: 'Machine or band. Slow both ways.' }),
  // knee and tendon loading
  'wall-sit': { name: 'Wall sit', kind: 'hold', pat: 'tendon', knee: 1, sets: 5, sec: 45, rest: 60, place: A, cue: 'Thighs near level, or higher if it hurts. Discomfort up to 3 of 10 is fine.' },
  'leg-ext-hold': { name: 'Leg extension hold', kind: 'hold', pat: 'tendon', knee: 1, sets: 5, sec: 45, rest: 60, place: G, cue: 'Knee at about 60 degrees, hold still, firm effort.' },
  'calf-raise': reps('Slow calf raises, per leg', 'calf', { unit: 'bw', lo: 10, hi: 15, sets: 3, rest: 45, place: A, cue: 'Up on two feet, down on one for 3 seconds.' }),
  'leg-press': reps('Slow leg press', 'legs', { place: G, knee: 2, lo: 8, hi: 12, step: 10, rest: 120, cue: '3 seconds down, 3 seconds up.' }),
  'step-down': reps('Slow step-down, per leg', 'legs', { unit: 'bw', knee: 2, lo: 6, hi: 10, sets: 3, cue: 'Low step. Knee over toes, 3 seconds down.' }),
  'goblet-squat': reps('Goblet squat', 'legs', { knee: 2, lo: 8, hi: 12, rest: 120, cue: 'Slow down, only as deep as feels good.' }),
  'reverse-lunge': reps('Reverse lunges, per leg', 'legs', { unit: 'lb each', knee: 2, lo: 8, hi: 12, sets: 2, cue: 'Step back softly, push through the front heel.' }),
  'split-squat': reps('Split squat, per leg', 'legs', { unit: 'bw', knee: 2, lo: 6, hi: 8, place: A, cue: '3 seconds down, only as deep as feels good. Add a backpack, then put the back foot on a chair.' }),
  // landings and spring
  'box-jump': reps('Box jump, stick it', 'spring', { unit: 'bw', knee: 3, lo: 5, hi: 6, step: 0, contacts: 1, rest: 90, cue: 'Land quietly, hold 2 seconds, step down.' }),
  'line-hops': reps('Side-to-side line hops', 'spring', { unit: 'bw', knee: 3, lo: 10, hi: 10, sets: 2, step: 0, contacts: 1, rest: 60, cue: 'Small, quiet, quick.' }),
  'jump-rope': { name: 'Jump rope', kind: 'hold', pat: 'spring', knee: 3, sets: 2, sec: 60, rest: 60, place: B, cue: 'Tiny hops. Stop if it gets heavy.' },
  'pogo': reps('Pogo hops', 'spring', { unit: 'bw', knee: 4, lo: 10, hi: 10, sets: 2, step: 0, contacts: 1, rest: 60, cue: 'Ankles only, stiff and springy.' }),
  'broad-jump': reps('Broad jump, stick it', 'spring', { unit: 'bw', knee: 4, lo: 4, hi: 5, sets: 3, step: 0, contacts: 1, cue: 'Hold every landing.' }),
  'lateral-bound': reps('Lateral bounds, per side', 'spring', { unit: 'bw', knee: 4, lo: 4, hi: 5, sets: 2, step: 0, contacts: 2, cue: 'Push off one leg, absorb on the other.' }),
  // cardio, heat, mobility
  'elliptical': { name: 'Elliptical', kind: 'cardio', pat: 'easy', knee: 0, min: 40, place: G, cue: 'You could talk, but would rather not.' },
  'bike': { name: 'Bike', kind: 'cardio', pat: 'easy', knee: 0, min: 40, place: B, cue: 'You could talk, but would rather not.' },
  'incline-walk': { name: 'Incline treadmill walk', kind: 'cardio', pat: 'easy', knee: 0, min: 40, place: G, cue: 'Raise the incline, not the speed.' },
  'intervals': { name: '4-minute intervals', kind: 'cardio', pat: 'hard', knee: 0, min: 40, hard: true, place: G, cue: 'Bike or elliptical. Hard but even: the last minute should be tough, not the first.' },
  'sauna': { name: 'Sauna', kind: 'heat', pat: 'heat', knee: 0, min: 15, place: G, cue: 'Drink water first. Get out if you feel dizzy.' },
  // kind mob, so it fills no bucket: walks are background movement, and Garmin counts hikes by effort
  'walk': { name: 'Walk or hike', kind: 'mob', pat: 'mob', knee: 0, min: 30, place: A, cue: 'Easy pace, hills welcome. Take long descents gently.' },
  'mobility': { name: 'Mobility', kind: 'mob', pat: 'mob', knee: 0, min: 5, place: A, cue: 'Hang from a bar if you have one, cat-cow, hip flexor stretch, ankle rocks. A minute each.' },
};
