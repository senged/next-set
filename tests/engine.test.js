import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine.js';
import { mergeLog } from '../src/store.js';
import { syncNow } from '../src/sync.js';

const plan = {
  hr: { z2: [125, 138], hard: [158, 169] }, engineAfterBase: 2, ramp: { start: '2030-01-07', sets: [2, 3] },
  knee: { stage: 1, since: '2030-01-07', minDays: 14, maxPain: 3 },
  buckets: [{ id: 'strength', name: 'Strength', target: 2, star: true }, { id: 'base', name: 'Zone 2', target: 2, star: true }, { id: 'engine', name: 'Intervals', target: 1, star: true }, { id: 'power', name: 'Spring', target: 2 }, { id: 'heat', name: 'Sauna', target: 2 }],
  sessions: [
    { id: 'upper', name: 'Upper', bucket: 'strength', feel: 'lift', place: ['gym', 'home'], minTime: 20, blocks: [{ any: ['dip'] }, { any: ['lat-pulldown', 'pull-up'] }, { any: ['chest-press', 'push-up'] }, { any: ['knee-raise'] }, { any: ['sauna'], extra: true }] },
    { id: 'lower', name: 'Lower', bucket: 'strength', feel: 'lift', place: ['gym', 'home'], minTime: 20, blocks: [{ any: ['wall-sit'] }, { any: ['rdl'] }, { any: ['leg-press', 'goblet-squat'] }] },
    { id: 'base', name: 'Base', bucket: 'base', feel: 'cardio', place: ['gym'], minTime: 20, blocks: [{ any: ['elliptical', 'bike'] }, { any: ['sauna'], extra: true }] },
    { id: 'engine', name: 'Engine', bucket: 'engine', feel: 'cardio', place: ['gym'], minTime: 40, blocks: [{ any: ['intervals'] }] },
    { id: 'spring', name: 'Spring', bucket: 'power', feel: 'easy', place: ['gym', 'home'], minTime: 15, byStage: { 1: [{ any: ['wall-sit'] }], 2: [{ any: ['step-down'] }], 3: [{ any: ['box-jump'] }], 4: [{ any: ['pogo'] }] } },
    { id: 'easy', name: 'Easy', bucket: 'heat', feel: 'easy', easy: true, place: ['gym', 'home'], blocks: [{ any: ['mobility'] }, { any: ['sauna'] }] }],
};
let n = 0;
const W = (date, items, o = {}) => ({ id: 'w' + ++n, type: 'workout', date, updated: ++n, name: 'W', items: Object.entries(items).map(([ex, sets]) => ({ ex, sets })), ...o });
const R = (reps, weight, k = 2) => Array.from({ length: k }, () => ({ reps, weight }));
const st = (log = [], o = {}) => ({ plan, coach: { activities: [], daily: [] }, log, ...o });
const ctx = { energy: 'ok', time: 60, place: 'gym', knee: 0, feel: null };
const D = '2030-01-08';

test('a wandering first day still earns its buckets', () => {
  const c = E.creditFor(plan, W(D, { elliptical: [{ min: 45 }], dip: R(8, 0), 'knee-raise': R(15, 0, 1), 'chest-press': R(10, 45), curl: R(8, 35), 'back-ext': R(10, 0, 1), sauna: [{ min: 15 }] }));
  assert.deepEqual([...c.buckets].sort(), ['base', 'heat', 'strength']);
});
test('repeating yesterday is refused, names the lifts and says when', () => {
  const r = E.recommend(st([W('2030-01-07', { dip: R(8, 0), 'chest-press': R(10, 45), curl: R(8, 35, 3) })]), ctx, D);
  const up = r.no.find(x => x.id === 'upper');
  assert.match(up.no[0], /yesterday: dips and chest press machine\. Good again tomorrow/);
  assert.ok(r.pick && r.pick.id !== 'upper');
});
test('two days later the same lifts are fine', () => {
  const r = E.recommend(st([W('2030-01-06', { dip: R(8, 0), 'chest-press': R(10, 45) })]), ctx, D);
  assert.ok(!r.no.some(x => x.id === 'upper'));
});
test('no jumping or squatting reaches the plan in stage 1, whatever is chosen', () => {
  for (const place of ['gym', 'home']) for (const knee of [0, 3, 4, 6, 10]) for (const s of plan.sessions)
    for (const i of E.buildSession(st(), s, { ...ctx, place, knee, time: 90 }, D).items) assert.ok(E.exOf(plan, i.ex).knee <= (knee > 5 ? 0 : 1), `${i.ex} at pain ${knee}`);
});
test('stage 3 opens plyos, pain closes them again, soccer yesterday blocks them', () => {
  const up = { id: 's', type: 'stage', date: '2030-01-07', stage: 3, updated: 1 }, spring = plan.sessions[4];
  assert.equal(E.buildSession(st([up]), spring, ctx, D).items[0].ex, 'box-jump');
  assert.equal(E.buildSession(st([up]), spring, { ...ctx, knee: 4 }, D).items[0].ex, 'wall-sit');
  const r = E.recommend(st([up], { coach: { activities: [{ date: '2030-01-07', sport: 'other', name: 'Soccer', min: 50, avg_hr: 140, max_hr: 180 }], daily: [] } }), ctx, D);
  assert.match(r.no.find(x => x.id === 'spring').no.join(), /Soccer yesterday/);
});
test('intervals stay locked until the base is there, and after a hard day', () => {
  assert.match(E.recommend(st(), ctx, D).no.find(x => x.id === 'engine').no[0], /2 more Zone 2/);
  const base = [W('2030-01-02', { bike: [{ min: 40 }] }), W('2030-01-04', { bike: [{ min: 40 }] })];
  assert.ok(!E.recommend(st(base), ctx, D).no.some(x => x.id === 'engine'));
  assert.ok(E.recommend(st(base), { ...ctx, energy: 'low' }, D).no.some(x => x.id === 'engine'));
  assert.ok(E.recommend(st([...base, W('2030-01-07', { intervals: [{ min: 36 }] })]), ctx, D).no.some(x => x.id === 'engine'));
});
test('with an hour at the gym, a full session beats a 15-minute one; previews speak from today', () => {
  const log = [W('2030-01-07', { bike: [{ min: 45 }], dip: R(8, 0), 'chest-press': R(10, 45), curl: R(8, 35) })];
  assert.equal(E.recommend(st(log), ctx, D).pick.id, 'lower');
  assert.match(E.recommend(st(log), ctx, D, '2030-01-07').no.find(x => x.id === 'upper').no[0], /close to today.*Good again Wednesday/);
});
test('mood steers the pick; low energy gets the easy option', () => {
  assert.equal(E.recommend(st(), { ...ctx, feel: 'cardio' }, D).pick.id, 'base');
  assert.ok(['upper', 'lower'].includes(E.recommend(st(), { ...ctx, feel: 'lift' }, D).pick.id));
  assert.equal(E.recommend(st(), { ...ctx, energy: 'low', feel: 'easy' }, D).pick.id, 'easy');
});
test('there is always something to do', () => {
  for (const energy of ['low', 'ok', 'high']) for (const time of [20, 40, 60]) for (const place of ['gym', 'home']) for (const knee of [0, 4, 8]) for (const feel of [null, 'lift', 'cardio', 'easy'])
    assert.ok(E.recommend(st([W('2030-01-07', { dip: R(8, 0), rdl: R(8, 30), 'lat-pulldown': R(8, 80) })]), { energy, time, place, knee, feel }, D).pick, JSON.stringify({ energy, time, place, knee, feel }));
});
test('walks count for nothing, effort decides the rest, same day counts once', () => {
  const a = (o) => [...E.creditForActivity(plan, { min: 40, ...o }).buckets];
  assert.deepEqual(a({ sport: 'walk', avg_hr: 130 }), []);
  assert.deepEqual(a({ sport: 'hike', avg_hr: 98 }), []);
  assert.deepEqual(a({ sport: 'mtb', avg_hr: 130 }), ['base']);
  assert.deepEqual(a({ sport: 'mtb', avg_hr: 150 }), ['engine']);
  const s = st([W(D, { bike: [{ min: 40 }] })], { coach: { activities: [{ date: D, sport: 'indoor', name: 'Cardio', min: 41, avg_hr: 130 }] } });
  assert.equal(E.week(s, D).find(b => b.id === 'base').done, 1);
});
test('progression: add a rep, then add weight; back off after a layoff; hold when it was hard', () => {
  const p = (reps, date, feel) => E.prescribe(st([W(date, { 'chest-press': R(reps, 45) }, { feel })]), 'chest-press', {}, D);
  assert.deepEqual([p(10, '2030-01-05').weight, p(10, '2030-01-05').aim], [45, 11]);
  assert.deepEqual([p(12, '2030-01-05').weight, p(12, '2030-01-05').aim], [50, 8]);
  assert.equal(p(12, '2030-01-05', 'hard').weight, 45);
  assert.equal(p(12, '2029-11-01').weight, 40);
  assert.equal(p(10, '2030-01-05').sets, 2); // ramp week 1
});
test('sessions fit the time available', () => {
  for (const time of [20, 40, 60]) for (const s of plan.sessions) if ((s.minTime || 0) <= time) assert.ok(E.buildSession(st(), s, { ...ctx, time }, D).mins <= time + 5, `${s.id} ${time}`);
});
test('moving up a knee stage needs time, calm check-ins and actual work', () => {
  const log = []; for (let i = 1; i <= 14; i += 2) { const d = E.addDays('2030-01-07', i); log.push({ id: 'c' + i, type: 'checkin', date: d, knee: 1, updated: i }, W(d, { 'wall-sit': [{ sec: 45 }] })); }
  assert.equal(E.stageReady(st(log), '2030-01-21').ok, true);
  assert.equal(E.stageReady(st(log), '2030-01-15').ok, false);
  log[2].knee = 5; assert.equal(E.stageReady(st(log), '2030-01-21').ok, false);
});
test('the big picture follows the ramp, knee stage and Zone 2 count', () => {
  const a = E.outlook(st(), D);
  assert.match(a.now[0], /^Week 1: up to 2 sets/); assert.match(a.now[1], /stage 1/);
  assert.match(a.next[0], /^Jan 14: up to 3 sets/); assert.match(a.next[1], /stage 2: Jan 21 at the earliest/); assert.match(a.next[2], /after 2 more Zone 2 sessions/);
  const log = ['2030-01-08', '2030-01-10'].map(d => W(d, { elliptical: [{ min: 40 }] }));
  const b = E.outlook(st([...log, { id: 's', type: 'stage', date: '2030-01-22', stage: 4, updated: 1 }]), '2030-01-22');
  assert.match(b.now[0], /^Week 3: up to 3 sets/); assert.deepEqual(b.next, []);
  assert.deepEqual(E.outlook({ ...st(), plan: { ...plan, ramp: null, knee: null, engineAfterBase: 0 } }, D), { now: [], next: [] });
});
test('the session list holds back what the knee stage does not allow yet', () => {
  const legs = log => E.menu(st(log)).find(s => s.id === 'lower').blocks[2];
  assert.deepEqual(legs([]).open, []); assert.deepEqual(legs([]).later.map(x => x.stage), [2, 2]);
  assert.deepEqual(legs([{ id: 's', type: 'stage', date: D, stage: 2, updated: 1 }]).later, []);
});
test('heavy and light days take turns and keep separate weights', () => {
  const p = structuredClone(plan); p.ramp = null; p.exercises = { 'chest-press': { heavy: { lo: 3, hi: 5, rest: 180 } } };
  const up = p.sessions[0]; up.cycle = { from: '2030-02-01', before: 'light', order: ['heavy', 'light'] };
  const s = log => ({ ...st(log), plan: p }), U = (date, mode, reps, w) => W(date, { 'chest-press': R(reps, w) }, { session: 'upper', mode });
  assert.equal(E.modeFor(s([]), up, '2030-01-31'), 'light');
  const log = [U('2030-01-30', 'light', 10, 100)];
  assert.equal(E.modeFor(s(log), up, '2030-02-02'), 'heavy');
  const first = E.prescribe(s(log), 'chest-press', {}, '2030-02-02', 'heavy');
  assert.equal(first.hi, 5); assert.equal(first.weight, 110); assert.match(first.why, /First heavy day/);
  log.push(U('2030-02-02', 'heavy', 5, 120)); assert.equal(E.modeFor(s(log), up, '2030-02-05'), 'light');
  assert.equal(E.prescribe(s(log), 'chest-press', {}, '2030-02-05', 'light').weight, 100);
  log.push(U('2030-02-05', 'light', 12, 100)); assert.equal(E.modeFor(s(log), up, '2030-02-25'), 'heavy');
  // the last heavy day was over 3 weeks ago, but light work since means no layoff cut
  assert.equal(E.prescribe(s(log), 'chest-press', {}, '2030-02-25', 'heavy').weight, 125);
  assert.equal(E.prescribe(s(log), 'chest-press', {}, '2030-02-25', 'light').weight, 105);
  // no mode saved: judged by reps
  log.push(W('2030-02-26', { 'chest-press': R(4, 130) })); assert.equal(E.lastOf(s(log), 'chest-press', '2030-02-27', 'heavy').date, '2030-02-26');
  assert.match(E.buildSession(s(log), up, ctx, '2030-02-27').name, /, heavy$/);
});
test('traveling without a gym offers only what needs no gym, and hides it otherwise', () => {
  const p = structuredClone(plan);
  p.sessions[0].place = ['gym'];
  p.sessions.push({ id: 'travel', name: 'Travel strength', bucket: 'strength', feel: 'lift', place: ['travel'], blocks: ['wall-sit', 'split-squat', 'push-up', 'backpack-row', 'calf-raise', 'single-leg-rdl', 'single-leg-bridge', 'side-plank'].map(x => ({ any: [x] })) },
    { id: 'walk', name: 'Walk or hike', why: 'Keep moving.', feel: 'cardio', place: ['travel'], blocks: [{ any: ['walk'] }] });
  const s = (log = []) => ({ ...st(log), plan: p }), go = { ...ctx, place: 'travel' }, r = E.recommend(s(), go, D);
  assert.equal(r.pick.id, 'travel'); assert.ok(!r.pick.items.some(i => i.ex === 'split-squat'), 'stage 1 holds back split squats');
  for (const o of [r.pick, ...r.others]) for (const i of o.items) assert.ok(E.exOf(p, i.ex).place.includes('travel'), i.ex);
  assert.deepEqual(r.no.find(x => x.id === 'upper').no, ['Needs the gym.']);
  assert.deepEqual(r.others.find(x => x.id === 'walk').why, ['Keep moving.']);
  const s2 = s([{ id: 's', type: 'stage', date: D, stage: 2, updated: 1 }]);
  assert.deepEqual(E.recommend(s2, { ...go, time: 20 }, D).pick.items.slice(0, 3).map(i => i.ex), ['wall-sit', 'split-squat', 'push-up']);
  const done = W(D, Object.fromEntries(r.pick.items.map(i => [i.ex, i.sec ? [{ sec: 30 }, { sec: 30 }] : R(8, 0)])));
  assert.ok(E.creditFor(p, done).buckets.has('strength')); assert.equal(E.creditFor(p, W(D, { walk: [{ min: 60 }] })).buckets.size, 0);
  const gym = E.recommend(s(), ctx, D); assert.ok(![gym.pick, ...gym.others, ...gym.no].some(x => ['travel', 'walk'].includes(x.id)));
});
test('strategy text is flagged once the plan changes after its review', () => {
  const p = (updated, reviewed) => E.strategyStale({ updated, strategy: { reviewed } });
  assert.equal(p('2030-01-10T12:00:00Z', '2030-01-08'), true); assert.equal(p('2030-01-08T12:00:00Z', '2030-01-08'), false); assert.equal(E.strategyStale({ updated: '2030' }), false);
});
test('merge keeps the newest edit and deletes', () => {
  const a = { id: '1', date: D, updated: 1 }, b = { ...a, updated: 2, deleted: true };
  assert.deepEqual(mergeLog([a], [b]), [b]); assert.deepEqual(mergeLog([b], [a]), [b]);
});

function fakeGitHub(files) {
  let sha = 1; const db = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, { sha: 's' + sha++, v: JSON.stringify(v) }])); let conflicts = 0;
  const R = (status, body) => ({ status, ok: status < 300, json: async () => body });
  return { db, conflictOnce() { conflicts = 1; }, fetch: async (url, o) => {
    const p = decodeURIComponent(url.split('/contents/')[1]);
    if (o.method === 'PUT') { const b = JSON.parse(o.body); if (conflicts) { conflicts--; return R(409, {}); } if (db[p] && db[p].sha !== b.sha) return R(409, {}); db[p] = { sha: 's' + sha++, v: Buffer.from(b.content, 'base64').toString() }; return R(200, {}); }
    if (p === '' || p === 'log') { const pre = p ? p + '/' : ''; const names = new Set(Object.keys(db).filter(k => k.startsWith(pre)).map(k => k.slice(pre.length).split('/')[0])); return names.size || !p ? R(200, [...names].map(name => ({ name }))) : R(404); }
    return db[p] ? R(200, { sha: db[p].sha, content: Buffer.from(db[p].v).toString('base64') }) : R(404);
  } };
}
test('sync: both sides end up with everything, conflicts retry, second run is a no-op', async () => {
  const g = fakeGitHub({ 'plan.json': { updated: '2030', x: 'café' }, 'log/2030-01.json': [{ id: 'mac', date: '2030-01-02', updated: 5 }] });
  g.conflictOnce();
  const r = await syncNow({ plan: { updated: '2029' }, coach: null, log: [{ id: 'phone', date: '2030-01-03', updated: 6, note: 'züm' }] }, { repo: 'a/b', token: 't' }, g.fetch);
  assert.equal(r.plan.x, 'café'); assert.deepEqual(r.log.map(x => x.id), ['mac', 'phone']);
  assert.equal(JSON.parse(g.db['log/2030-01.json'].v)[1].note, 'züm');
  assert.equal((await syncNow(r, { repo: 'a/b', token: 't' }, g.fetch)).sent, 0);
});
