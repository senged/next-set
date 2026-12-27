// The coach: pure functions, no DOM, no storage. Everything it says comes from the log and the plan.
import { LIBRARY } from './library.js';

const p2 = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const noon = s => new Date(s + 'T12:00:00');
export const addDays = (s, n) => { const d = noon(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((noon(b) - noon(a)) / 864e5);
export const dayName = (s, today) => {
  const n = daysBetween(today, s);
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : noon(s).toLocaleDateString('en-US', { weekday: 'long' });
};
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);

// With mode 'heavy', an exercise that has a `heavy` range in the plan uses it. Otherwise the normal (light) range applies.
export const exOf = (plan, id, mode) => { const e = baseEx(plan, id); return mode === 'heavy' && e.heavy ? { ...e, ...e.heavy } : e; };
const baseEx = (plan, id) => ({ ...(LIBRARY[id] || { name: id, kind: 'reps', pat: 'other', knee: 0, unit: 'lb', sets: 2, lo: 8, hi: 12, step: 5, rest: 60, place: ['gym', 'home'] }), ...(plan.exercises?.[id] || {}), id });
export const live = log => log.filter(r => !r.deleted);
export const workouts = log => live(log).filter(r => r.type === 'workout');

const low = s => s[0].toLowerCase() + s.slice(1);
const LIFT = new Set(['push', 'pull', 'arms', 'core', 'hinge', 'hips', 'legs']);
const SPRING = new Set(['tendon', 'calf', 'spring']);

// What a logged workout counts toward, judged by what was done, not by its title.
export function creditFor(plan, w) {
  const pats = {}, b = new Set(); let hard = false, impact = false;
  for (const it of w.items) {
    const e = exOf(plan, it.ex);
    if (!it.sets.length) continue;
    if (e.kind === 'cardio') {
      const min = it.sets.reduce((a, s) => a + (s.min || 0), 0);
      if (min >= 20) { b.add(e.hard ? 'engine' : 'base'); if (e.hard) hard = true; }
    } else if (e.kind === 'heat') { if (it.sets.reduce((a, s) => a + (s.min || 0), 0) >= 8) b.add('heat'); }
    else if (e.kind !== 'mob') { pats[e.pat] = (pats[e.pat] || 0) + it.sets.length; if (e.knee >= 3) impact = true; }
  }
  const sum = set => Object.entries(pats).reduce((a, [k, n]) => a + (set.has(k) ? n : 0), 0);
  if (sum(LIFT) >= 6) b.add('strength');
  if (sum(SPRING) >= 4) b.add('power');
  return { buckets: b, pats, hard, impact };
}

// Garmin activities count by effort. Walks are background movement and never fill a bucket.
export function creditForActivity(plan, a) {
  const [lo] = plan.hr.z2, min = a.min || 0, hr = a.avg_hr || 0, b = new Set();
  if (a.sport === 'walk') return { buckets: b, pats: {}, hard: false, impact: false };
  const soccer = /soccer|futsal/i.test(a.name || '');
  const hard = min >= 20 && (hr > plan.hr.z2[1] + 6 || (soccer && (a.max_hr || 0) >= plan.hr.hard[0]));
  if (hard) b.add('engine'); else if (min >= 25 && hr >= lo) b.add('base');
  const impact = soccer || a.sport === 'run' || a.sport === 'alpine_ski' || (a.sport === 'hike' && min >= 45);
  return { buckets: b, pats: {}, hard, impact };
}

export function history(st) {
  const h = workouts(st.log).map(w => ({ date: w.date, name: w.name, src: 'app', w, ...creditFor(st.plan, w) }));
  for (const a of st.coach?.activities || []) h.push({ date: a.date, name: a.name, src: 'garmin', a, ...creditForActivity(st.plan, a) });
  return h.sort((x, y) => x.date < y.date ? 1 : x.date > y.date ? -1 : 0);
}

// Distinct days per bucket in a rolling window, so a watch recording and an app log of one session count once.
export function bucketDays(h, bucket, today, days) {
  return new Set(h.filter(x => x.buckets.has(bucket) && x.date <= today && daysBetween(x.date, today) < days).map(x => x.date)).size;
}
export const week = (st, today) => { const h = history(st); return st.plan.buckets.map(b => ({ ...b, done: bucketDays(h, b.id, today, 7) })); };

export function stage(st) {
  const k = st.plan.knee; if (!k) return { n: 4, since: null };
  const ev = live(st.log).filter(r => r.type === 'stage' && r.date >= k.since).sort((a, b) => a.updated - b.updated).at(-1);
  return ev ? { n: ev.stage, since: ev.date } : { n: k.stage, since: k.since };
}
export function stageReady(st, today) {
  const k = st.plan.knee, s = stage(st); if (!k || s.n >= 4) return null;
  const min = k.minDays || 14, inStage = daysBetween(s.since, today);
  const checks = live(st.log).filter(r => r.type === 'checkin' && r.knee != null && r.date > s.since && daysBetween(r.date, today) < 14);
  const calm = checks.filter(r => r.knee <= 2).length;
  const holds = workouts(st.log).filter(w => w.date >= s.since && w.items.some(i => ['tendon', 'legs', 'spring'].includes(exOf(st.plan, i.ex).pat) && i.sets.length)).length;
  return { ok: inStage >= min && checks.length >= 5 && calm === checks.length && holds >= 5, inStage, min, checks: checks.length, calm, holds };
}
// The knee level allowed today: the rehab stage, cut back when it hurts.
export function kneeCap(st, ctx) {
  if (!st.plan.knee) return 4;
  const n = stage(st).n, pain = ctx.knee ?? 0, max = st.plan.knee.maxPain ?? 3;
  return pain > max + 2 ? 0 : pain > max ? Math.min(n, 1) : pain === max ? Math.min(n, 2) : n;
}

// Heavy and light work progress separately. Workouts logged without a mode are judged by their reps.
const modeOf = (e, w, sets) => w.mode || (Math.max(...sets.map(s => s.reps || 0)) <= e.heavy.hi ? 'heavy' : 'light');
export function lastOf(st, exId, before, mode) {
  const e = exOf(st.plan, exId), split = mode && e.heavy;
  for (const w of workouts(st.log).filter(w => !before || w.date <= before).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.updated - a.updated)) {
    const it = w.items.find(i => i.ex === exId && i.sets.length);
    if (it && (!split || modeOf(e, w, it.sets) === mode)) return { date: w.date, sets: it.sets, feel: w.feel };
  }
  return null;
}
export function rampSets(plan, today) {
  const r = plan.ramp; if (!r) return 99;
  return r.sets[Math.max(0, Math.min(r.sets.length - 1, Math.floor(daysBetween(r.start, today) / 7)))];
}

// Easy sessions still needed in the last 4 weeks before hard intervals open up.
export const baseNeed = (st, today) => Math.max(0, (st.plan.engineAfterBase || 0) - bucketDays(history(st), 'base', today, 28));

// The big picture for the Plan tab. Worked out from the same data that picks workouts, so it cannot drift from them.
const shortDate = s => noon(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const setsText = n => `up to ${n} set${n > 1 ? 's' : ''} per lift`;
export function outlook(st, today) {
  const { ramp, knee, sessions } = st.plan, now = [], next = [];
  if (ramp) {
    const week = Math.max(0, Math.floor(daysBetween(ramp.start, today) / 7)), sets = rampSets(st.plan, today);
    now.push(`Week ${week + 1}: ${setsText(sets)}.`);
    const up = ramp.sets.findIndex((s, i) => i > week && s !== sets);
    if (up > 0) next.push(`${shortDate(addDays(ramp.start, up * 7))}: ${setsText(ramp.sets[up])}.`);
  }
  if (knee) {
    const s = stage(st), rd = stageReady(st, today), nm = n => `stage ${n}${knee.stages?.[n - 1] ? ` (${low(knee.stages[n - 1].name)})` : ''}`;
    now.push(`${knee.label || 'Knee'}: ${nm(s.n)}.`);
    if (rd) {
      const from = addDays(s.since, rd.min);
      next.push(rd.ok ? `Knee ${nm(s.n + 1)} is ready when you are.` : `Knee ${nm(s.n + 1)}: ${from > today ? `${shortDate(from)} at the earliest, ` : ''}once it stays calm.`);
    }
  }
  for (const s of sessions.filter(s => s.cycle)) {
    if (today < s.cycle.from) { now.push(`${s.name}: ${s.cycle.before} days.`); next.push(`${shortDate(s.cycle.from)}: ${s.name.toLowerCase()} starts taking turns, ${s.cycle.order.join(', then ')}.`); }
    else now.push(`${s.name}: next one is ${modeFor(st, s, today)}.`);
  }
  if (sessions.some(s => s.bucket === 'engine')) {
    const need = baseNeed(st, today);
    if (need) next.push(`Intervals: after ${need} more Zone 2 session${need > 1 ? 's' : ''}.`);
  }
  return { now, next };
}
// Every session in the plan, and which exercises the current knee stage holds back.
export function menu(st) {
  const n = stage(st).n;
  return st.plan.sessions.map(def => ({
    id: def.id, name: def.name, why: def.why || '', bucket: st.plan.buckets.find(b => b.id === def.bucket)?.name || '',
    blocks: (def.byStage ? def.byStage[String(n)] || [] : def.blocks).map(b => {
      const es = b.any.map(id => exOf(st.plan, id));
      return { extra: !!b.extra, open: es.filter(e => e.knee <= n).map(e => e.name), later: es.filter(e => e.knee > n).map(e => ({ name: e.name, stage: e.knee })) };
    }),
  }));
}
// True when the plan was edited after its written strategy was last checked.
export const strategyStale = plan => !!(plan.strategy?.reviewed && plan.updated && iso(new Date(plan.updated)) > plan.strategy.reviewed);

// Which kind of day a session is next: `before` until the cycle starts, then the modes take turns.
export function modeFor(st, def, today) {
  const c = def?.cycle; if (!c) return null;
  if (today < c.from) return c.before;
  const last = workouts(st.log).filter(w => w.session === def.id && w.mode && w.date >= c.from && w.date <= today).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.updated - a.updated)[0];
  return c.order[last ? (c.order.indexOf(last.mode) + 1) % c.order.length : 0];
}
// First time in a range: estimate from the other kind of day (Epley), leaving about 2 reps in the tank.
function firstWeight(e, other) {
  const best = other.sets.reduce((a, s) => (s.weight || 0) > (a.weight || 0) ? s : a), w = best.weight || 0;
  return !w || !/^lb( each| per side)?$/.test(e.unit) ? w : Math.round(w * (1 + best.reps / 30) / (1 + (e.hi + 2) / 30) / 5) * 5;
}

// Today's target for one exercise: repeat until every set hits the top of the range, then add a little.
export function prescribe(st, exId, block, today, mode) {
  const e = { ...exOf(st.plan, exId, mode), ...block }, any = lastOf(st, exId, today), last = lastOf(st, exId, today, mode || 'light'), t = { ex: exId, last };
  if (e.kind === 'hold') return { ...t, sets: e.sets, sec: e.sec };
  if (e.kind !== 'reps') {
    if (e.hard) {
      const n = bucketDays(history(st), 'engine', today, 60);
      const rounds = n < 3 ? 3 : 4; return { ...t, rounds, min: 10 + rounds * 7 + 5 };
    }
    return { ...t, min: e.min };
  }
  const sets = LIFT.has(e.pat) ? Math.min(e.sets, rampSets(st.plan, today)) : e.sets;
  let weight = null, aim = e.lo, why = e.unit === 'bw' ? '' : 'First time: pick a weight that leaves 3 good reps in the tank.';
  if (!last && any && e.heavy) {
    weight = firstWeight(e, any);
    why = mode === 'heavy' ? 'First heavy day: adjust the weight until 5 reps leaves about 2 more.' : 'First light day: adjust the weight until the last set leaves 2 or 3 more.';
  }
  if (last) {
    const w = last.sets.map(s => s.weight || 0), min = Math.min(...last.sets.map(s => s.reps));
    weight = e.unit === 'lb assist' ? Math.min(...w) : Math.max(...w);
    aim = Math.min(e.hi, Math.max(e.lo, min)); why = '';
    if (daysBetween(any.date, today) > 21) { if (weight && e.step > 0) weight = Math.round(weight * 0.9 / 5) * 5; aim = e.lo; why = 'Been a while, so a bit lighter.'; }
    else if (min >= e.hi && last.sets.length >= Math.min(2, sets) && last.feel !== 'hard') {
      if (e.step) { weight = Math.max(0, weight + e.step); aim = e.lo; why = e.step < 0 ? `You hit ${e.hi}s, so ${-e.step} lb less assist.` : `You hit ${e.hi}s, so add ${e.step} lb.`; }
      else why = 'Top of the range. Go slower or pick a harder version.';
    } else if (min < e.hi && last.feel !== 'hard' && min >= e.lo) { aim = min + 1; why = 'One more rep than last time.'; }
  }
  return { ...t, sets, lo: e.lo, hi: e.hi, weight, aim, why };
}
const minutes = (e, t) => e.kind === 'reps' ? t.sets * (40 + e.rest) / 60 : e.kind === 'hold' ? t.sets * (t.sec + e.rest) / 60 : t.min;

export function optionsFor(st, block, ctx) {
  const cap = kneeCap(st, ctx);
  return block.any.filter(id => { const e = exOf(st.plan, id); return e.place.includes(ctx.place) && e.knee <= cap; });
}
export function buildSession(st, def, ctx, today) {
  const blocks = def.byStage ? def.byStage[String(Math.max(1, Math.min(stage(st).n, kneeCap(st, ctx) || 1)))] : def.blocks;
  const mode = modeFor(st, def, today); let items = [], dropped = 0;
  for (const b of blocks) {
    const opts = optionsFor(st, b, ctx); if (!opts.length) { dropped++; continue; }
    // keep using whichever option was done last, so progress is comparable
    const id = opts.map(o => [o, lastOf(st, o, today)?.date || '']).sort((x, y) => x[1] < y[1] ? 1 : x[1] > y[1] ? -1 : 0)[0][0];
    const { any, extra, ...over } = b, t = prescribe(st, id, over, today, mode);
    items.push({ ...t, opts, extra: !!extra, mins: minutes(exOf(st.plan, id, mode), t) });
  }
  const total = () => items.reduce((a, i) => a + i.mins, 0);
  // Fit the time: optional extras go first, then the end of the list, then cardio shrinks.
  while (total() > ctx.time + 2 && items.some(i => i.extra)) items.splice(items.findLastIndex(i => i.extra), 1);
  while (total() > ctx.time + 2 && items.length > 2) items.pop();
  if (total() > ctx.time) { const c = items.find(i => exOf(st.plan, i.ex).kind === 'cardio' && !i.rounds); if (c) { const was = c.min; c.min = Math.max(20, Math.round((c.min - (total() - ctx.time)) / 5) * 5); c.mins += c.min - was; } }
  return { id: def.id, name: mode ? `${def.name}, ${mode}` : def.name, mode, bucket: def.bucket, items, mins: Math.round(total() / 5) * 5, dropped };
}

// `say` is the day the reader is on, so a preview of tomorrow still says "today" for today.
export function recommend(st, ctx, today, say = today) {
  const h = history(st), wk = week(st, today), plan = st.plan, out = [], cap = kneeCap(st, ctx);
  const recent = h.filter(x => { const d = daysBetween(x.date, today); return d >= 0 && d <= 1; });
  const hardLately = h.find(x => x.hard && daysBetween(x.date, today) >= 0 && daysBetween(x.date, today) <= 1);
  const impact = recent.find(x => x.impact);
  const daily = (st.coach?.daily || []).find(d => d.date === today);
  const lowReady = daily?.readiness != null && daily.readiness < 35;
  for (const def of plan.sessions) {
    if (ctx.place !== 'travel' && def.place.every(p => p === 'travel')) continue;
    const s = buildSession(st, def, ctx, today), b = wk.find(x => x.id === def.bucket), why = [], no = [];
    let score = 0;
    if (!def.place.includes(ctx.place)) no.push(`Needs the ${def.place[0]}.`);
    else if (!s.items.length) no.push('Nothing in it is OK for your knee today.');
    if ((def.minTime || 0) > ctx.time) no.push(`Needs about ${def.minTime} minutes.`);
    if (b) {
      const left = Math.max(0, b.target - b.done);
      score += left ? (b.star ? 3 : 1.6) * left / b.target : -2;
      why.push(left ? `${b.name}: ${b.done} of ${b.target} in the last 7 days.` : `${b.name} is already at ${b.done} of ${b.target}.`);
      // Anything else this session would fill counts too, so one good visit beats several scraps.
      const fills = creditFor(plan, { items: s.items.map(i => ({ ex: i.ex, sets: i.sets ? Array(i.sets).fill({}) : [{ min: i.min }] })) }).buckets;
      const also = wk.filter(x => x.id !== b.id && fills.has(x.id) && x.done < x.target);
      for (const x of also) score += (x.star ? 2 : 1) * (x.target - x.done) / x.target;
      if (also.length) why.push(`Also covers ${list(also.map(x => x.name))}.`);
    }
    if (!b && def.why) why.push(def.why);
    if (s.mode) why.push(s.mode === 'heavy' ? 'Heavy day: low reps, long rests, stop with about 2 left.' : 'Light day: more reps, stop with 2 or 3 left.');
    // Too close to something recent?
    const lifts = s.items.filter(i => LIFT.has(exOf(plan, i.ex).pat));
    if (lifts.length) {
      const clash = new Map();
      for (const r of recent) for (const [p, n] of Object.entries(r.pats)) if (n >= 2 && p !== 'core' && LIFT.has(p)) clash.set(p, r);
      const hit = lifts.filter(i => clash.has(exOf(plan, i.ex).pat));
      if (lifts.length >= 3 && hit.length / lifts.length >= 1 / 3) {
        const pats = new Set(hit.map(i => exOf(plan, i.ex).pat)), r = [...clash.entries()].find(([p]) => pats.has(p))[1];
        const names = r.w.items.filter(i => i.sets.length && pats.has(exOf(plan, i.ex).pat)).map(i => low(exOf(plan, i.ex).name));
        no.push(`Too close to ${dayName(r.date, say)}: ${list(names)}. Good again ${dayName(addDays(r.date, 2), say)}.`);
      } else {
        const pats = new Set(lifts.map(i => exOf(plan, i.ex).pat));
        const d = Math.min(...h.filter(x => x.date <= today && Object.keys(x.pats).some(p => pats.has(p) && p !== 'core' && x.pats[p] >= 2)).map(x => daysBetween(x.date, today)));
        score += Math.min(Number.isFinite(d) ? d : 8, 8) * 0.12;
        why.push(Number.isFinite(d) ? `Last trained these muscles ${d} days ago.` : 'These muscles have no recent work logged.');
      }
    }
    if (def.bucket === 'engine') {
      const need = baseNeed(st, today);
      if (need > 0) no.push(`Build the base first: ${need} more Zone 2 session${need > 1 ? 's open' : ' opens'} this up.`);
      if (hardLately) no.push(`Hard effort ${dayName(hardLately.date, say)}. Leave 2 days between.`);
      if (ctx.energy === 'low') no.push('Not on a low-energy day.');
      if (lowReady) no.push(`Garmin readiness is ${daily.readiness}.`);
      if (ctx.energy === 'high') score += 1;
    }
    if (s.items.some(i => exOf(plan, i.ex).knee >= 3) && impact) no.push(`Jumping needs a gap after ${impact.name} ${dayName(impact.date, say)}.`);
    if (s.items.some(i => exOf(plan, i.ex).knee >= 2) && impact) { score -= 1; why.push(`Knee already took load ${dayName(impact.date, say)}, so keep it slow.`); }
    if (ctx.energy === 'low' || lowReady) {
      if (def.easy) { score += 2.5; why.push('Low energy: showing up is the win today.'); }
      else if (lifts.length) score -= 1.2;
    } else if (def.easy) score -= 1.5;
    if (ctx.feel && ctx.feel === def.feel) { score += 4; why.push('Fits what you feel like.'); }
    if (recent.some(r => r.src === 'app' && r.w.session === def.id)) { score -= 1; if (!lifts.length) why.push(`You also did this ${dayName(recent.find(r => r.w?.session === def.id).date, say)}. Fine to repeat, just less useful.`); }
    out.push({ ...s, def, score, why, no });
  }
  const ok = out.filter(o => !o.no.length).sort((a, b) => b.score - a.score);
  const avoid = [];
  if (plan.knee && cap < 3) avoid.push(cap === 0 ? 'Any knee loading today. It hurts too much for that.' : cap === 1 ? 'Jumping, squats and lunges. Holds only for the knee.' : 'Jumping and hopping. Slow leg work is fine.');
  if ((ctx.knee ?? 0) > (plan.knee?.maxPain ?? 3)) avoid.push('Soccer, running and long descents until the knee settles.');
  return { pick: ok[0] || null, others: ok.slice(1), no: out.filter(o => o.no.length), avoid, trainedToday: workouts(st.log).filter(w => w.date === today) };
}

export const summary = (plan, it) => {
  const e = exOf(plan, it.ex), s = it.sets; if (!s.length) return '';
  if (e.kind === 'reps') { const w = [...new Set(s.map(x => x.weight || 0))]; const same = s.every(x => x.reps === s[0].reps); return (same ? `${s.length} × ${s[0].reps}` : s.map(x => x.reps).join(', ')) + (w.some(Boolean) ? ` at ${w.join('/')} ${e.unit === 'bw' ? 'lb added' : e.unit}` : ''); }
  if (e.kind === 'hold') return `${s.length} × ${s[0].sec}s`;
  return s.map(x => `${x.min} min` + (x.hr ? `, ${x.hr} bpm` : '') + (x.temp ? `, ${x.temp}°F` : '')).join(' + ');
};
